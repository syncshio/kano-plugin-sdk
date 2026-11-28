import { existsSync, readFileSync, watch } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import type { PluginManifest } from './manifest/plugin-manifest'
import {
  checkPluginProject,
  formatArchiveSummary,
  packPluginDirectory,
  resolveDefaultPluginEntry
} from './package-check'
import { importPeerFromProject, kanoPlugin } from './vite'

interface DevBridgeFile {
  port: number
  token: string
  pid?: number
}

interface ParsedCliArgs {
  command: string
  flags: Record<string, string | boolean>
  positionals: string[]
}

function parseCliArgs(argv: string[]): ParsedCliArgs {
  const [command = 'help', ...rest] = argv
  const flags: Record<string, string | boolean> = {}
  const positionals: string[] = []
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]
    if (arg.startsWith('--')) {
      const key = arg.slice(2)
      const next = rest[i + 1]
      if (next && !next.startsWith('-')) {
        flags[key] = next
        i++
      } else {
        flags[key] = true
      }
    } else if (arg.startsWith('-') && arg.length === 2) {
      const key = arg.slice(1)
      const next = rest[i + 1]
      if (next && !next.startsWith('-')) {
        flags[key] = next
        i++
      } else {
        flags[key] = true
      }
    } else {
      positionals.push(arg)
    }
  }
  return { command, flags, positionals }
}

function getBridgeFilePath(): string {
  if (process.env.KANO_DEV_BRIDGE_FILE) {
    return resolve(process.env.KANO_DEV_BRIDGE_FILE)
  }
  const dataDir = process.env.KANO_DATA_DIR
    ? resolve(process.env.KANO_DATA_DIR)
    : join(homedir(), '.kano')
  return join(dataDir, 'client', 'dev-bridge.json')
}

function readBridgeInfo(): DevBridgeFile | null {
  const file = getBridgeFilePath()
  if (!existsSync(file)) return null
  try {
    const data = JSON.parse(readFileSync(file, 'utf8')) as Partial<DevBridgeFile>
    if (
      typeof data.port === 'number' &&
      data.port > 0 &&
      typeof data.token === 'string' &&
      data.token
    ) {
      return { port: data.port, token: data.token, pid: data.pid }
    }
  } catch {
    // bridge file may be mid-write
  }
  return null
}

function hasUserViteConfig(root: string): boolean {
  return ['vite.config.ts', 'vite.config.mts', 'vite.config.js', 'vite.config.mjs'].some((name) =>
    existsSync(join(root, name))
  )
}

function printHelp(): void {
  process.stdout.write(
    [
      'kano-plugin - Kano 官方插件开发与打包工具',
      '',
      '用法:',
      '  kano-plugin dev [--port 5180] [--no-connect]   启动本地 Vite DevServer 并自动挂载至 Kano 客户端',
      '  kano-plugin build [--no-sourcemap]             构建生产插件产物至 dist/',
      '  kano-plugin check [--dist]                     校验 plugin.json、package.json 与发布约束',
      '  kano-plugin pack [--out <file.tgz>]            执行完整预检、构建并生成可分发 .tgz 归档',
      ''
    ].join('\n')
  )
}

async function runCheck(root: string, requireDist: boolean): Promise<boolean> {
  const result = await checkPluginProject(root, { requireDist, requireStableVersion: true })
  for (const warning of result.warnings) {
    process.stdout.write(`[warn] ${warning}\n`)
  }
  if (!result.valid) {
    for (const error of result.errors) {
      process.stderr.write(`[error] ${error}\n`)
    }
    return false
  }
  const id = result.manifest?.id ?? 'unknown'
  const ver = result.manifest?.version ?? '0.0.0'
  process.stdout.write(`[ok] 插件校验通过: ${id}@${ver}\n`)
  return true
}

async function loadOptionalVuePlugin(root: string): Promise<unknown[]> {
  try {
    const mod = await importPeerFromProject<{ default?: () => unknown }>(root, '@vitejs/plugin-vue')
    return typeof mod.default === 'function' ? [mod.default()] : []
  } catch {
    return []
  }
}

async function runBuild(root: string, sourcemap: boolean): Promise<void> {
  const precheck = await checkPluginProject(root, {
    requireDist: false,
    requireStableVersion: true
  })
  if (!precheck.valid) {
    throw new Error(precheck.errors.join('\n'))
  }
  const { build } = await importPeerFromProject<{
    build: (cfg: Record<string, unknown>) => Promise<unknown>
  }>(root, 'vite')
  const useConfig = hasUserViteConfig(root)
  const vuePlugins = useConfig ? [] : await loadOptionalVuePlugin(root)
  await build({
    root,
    ...(useConfig
      ? {}
      : { configFile: false, plugins: [...vuePlugins, ...kanoPlugin({ sourcemap })] }),
    build: { sourcemap }
  })
  const postcheck = await checkPluginProject(root, {
    requireDist: true,
    requireStableVersion: true
  })
  if (!postcheck.valid) {
    throw new Error(postcheck.errors.join('\n'))
  }
  process.stdout.write(
    `[ok] 构建完成: ${postcheck.manifest!.id}@${postcheck.manifest!.version} -> ${postcheck.manifest!.runtime.entry}\n`
  )
}

async function runDev(root: string, portFlag?: number, noConnect = false): Promise<void> {
  const precheck = await checkPluginProject(root, {
    requireDist: false,
    requireStableVersion: false
  })
  if (!precheck.valid || !precheck.manifest) {
    throw new Error(precheck.errors.join('\n'))
  }

  const { createServer } = await importPeerFromProject<{
    createServer: (cfg: Record<string, unknown>) => Promise<{
      listen: (port?: number) => Promise<void>
      close: () => Promise<void>
      resolvedUrls?: { local?: string[] }
      httpServer?: { address: () => { port?: number } | string | null }
    }>
  }>(root, 'vite')

  const useConfig = hasUserViteConfig(root)
  const vuePlugins = useConfig ? [] : await loadOptionalVuePlugin(root)
  const server = await createServer({
    root,
    ...(useConfig
      ? {}
      : {
          configFile: false,
          plugins: [...vuePlugins, ...kanoPlugin({ allowPrereleaseVersion: true })]
        }),
    server: {
      host: '127.0.0.1',
      ...(portFlag ? { port: portFlag } : {})
    }
  })

  await server.listen(portFlag)
  const addr = server.httpServer?.address()
  const actualPort = typeof addr === 'object' && addr?.port ? addr.port : (portFlag ?? 5180)
  const devServerUrl = `http://127.0.0.1:${actualPort}`
  const entryAbs = resolveDefaultPluginEntry(root)
  const relEntry = entryAbs.slice(root.length).replace(/\\/g, '/').replace(/^\/+/, '')
  const entryUrl = `${devServerUrl}/${relEntry}`

  process.stdout.write(
    `[kano-plugin] DevServer 已启动: ${devServerUrl} (${precheck.manifest.id}@${precheck.manifest.version})\n`
  )

  let connectedPort: number | null = null
  let lastLogCursor = 0
  let stopping = false
  let currentManifest: PluginManifest = precheck.manifest

  async function syncWithBridge(action: 'register' | 'reload' | 'unregister'): Promise<void> {
    if (noConnect) return
    const bridge = readBridgeInfo()
    if (!bridge) {
      if (connectedPort !== null) {
        connectedPort = null
        process.stdout.write('[kano-plugin] Kano 开发桥已断开，等待客户端重新开启插件开发者模式…\n')
      }
      return
    }
    try {
      const res = await fetch(`http://127.0.0.1:${bridge.port}/dev/session/${action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bridge.token}`
        },
        body: JSON.stringify({
          pluginId: currentManifest.id,
          devServerUrl,
          entryUrl,
          sourceRoot: root,
          manifest: currentManifest
        }),
        signal: AbortSignal.timeout(3000)
      })
      if (res.ok && action !== 'unregister') {
        if (connectedPort !== bridge.port) {
          connectedPort = bridge.port
          process.stdout.write(
            `[kano-plugin] 已自动挂载至 Kano 客户端 (${currentManifest.id})，热更新已就绪\n`
          )
        }
      }
    } catch {
      if (connectedPort !== null && action !== 'unregister') {
        connectedPort = null
      }
    }
  }

  async function pollLogs(): Promise<void> {
    if (noConnect || stopping || connectedPort === null) return
    const bridge = readBridgeInfo()
    if (!bridge) return
    try {
      const res = await fetch(
        `http://127.0.0.1:${bridge.port}/dev/session/logs?pluginId=${encodeURIComponent(currentManifest.id)}&after=${lastLogCursor}`,
        {
          headers: { Authorization: `Bearer ${bridge.token}` },
          signal: AbortSignal.timeout(2000)
        }
      )
      if (!res.ok) return
      const payload = (await res.json()) as {
        cursor?: number
        entries?: Array<{ id: number; level: string; message: string; detail?: string }>
      }
      if (typeof payload.cursor === 'number') {
        lastLogCursor = payload.cursor
      }
      for (const item of payload.entries ?? []) {
        const stream =
          item.level === 'error' || item.level === 'warn' ? process.stderr : process.stdout
        stream.write(
          `[kano:${item.level}] ${item.message}${item.detail ? `\n  ${item.detail}` : ''}\n`
        )
      }
    } catch {
      // ignore transient poll failures
    }
  }

  if (!noConnect) {
    const initialBridge = readBridgeInfo()
    if (!initialBridge) {
      process.stdout.write(
        '[kano-plugin] 尚未检测到运行中的 Kano 开发桥：请在 Kano 客户端开启「插件开发者模式」，开启后将自动连接。\n'
      )
    } else {
      await syncWithBridge('register')
    }
  }

  const heartbeat = setInterval(() => {
    if (stopping) return
    void syncWithBridge('register').then(() => pollLogs())
  }, 1500)

  const manifestFile = join(root, 'plugin.json')
  let manifestTimer: ReturnType<typeof setTimeout> | null = null
  const manifestWatcher = existsSync(manifestFile)
    ? watch(manifestFile, () => {
        if (manifestTimer) clearTimeout(manifestTimer)
        manifestTimer = setTimeout(() => {
          try {
            const raw = JSON.parse(readFileSync(manifestFile, 'utf8')) as PluginManifest
            currentManifest = raw
            process.stdout.write('[kano-plugin] 检测到 plugin.json 变更，通知宿主原子重载…\n')
            void syncWithBridge('reload')
          } catch (err) {
            process.stderr.write(
              `[kano-plugin] plugin.json 解析失败: ${err instanceof Error ? err.message : String(err)}\n`
            )
          }
        }, 180)
      })
    : null

  async function shutdown(): Promise<void> {
    if (stopping) return
    stopping = true
    clearInterval(heartbeat)
    if (manifestTimer) clearTimeout(manifestTimer)
    manifestWatcher?.close()
    await syncWithBridge('unregister')
    await server.close()
    process.exit(0)
  }

  process.on('SIGINT', () => void shutdown())
  process.on('SIGTERM', () => void shutdown())
}

export async function runCli(argv = process.argv.slice(2)): Promise<void> {
  const { command, flags } = parseCliArgs(argv)
  const root = typeof flags.cwd === 'string' ? resolve(flags.cwd) : process.cwd()

  if (command === 'help' || command === '--help' || command === '-h' || flags.help) {
    printHelp()
    return
  }

  if (command === 'check') {
    const ok = await runCheck(root, Boolean(flags.dist))
    if (!ok) process.exit(1)
    return
  }

  if (command === 'build') {
    const sourcemap = flags['no-sourcemap'] ? false : true
    await runBuild(root, sourcemap)
    return
  }

  if (command === 'pack') {
    await runBuild(root, false)
    const out = typeof flags.out === 'string' ? flags.out : undefined
    const packed = await packPluginDirectory(root, out)
    process.stdout.write(`[ok] 已生成插件归档: ${formatArchiveSummary(packed)}\n`)
    return
  }

  if (command === 'dev') {
    const port = typeof flags.port === 'string' ? Number(flags.port) : undefined
    await runDev(root, port, Boolean(flags['no-connect']))
    return
  }

  process.stderr.write(`未知子命令: ${command}\n\n`)
  printHelp()
  process.exit(1)
}

runCli().catch((error) => {
  process.stderr.write(
    `[kano-plugin] 执行失败: ${error instanceof Error ? error.message : String(error)}\n`
  )
  process.exit(1)
})
