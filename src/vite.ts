import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, posix, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { HOST_EXPORTS } from './host-names'
import type { PluginManifest } from './manifest/plugin-manifest'
import { asRuntimePluginManifest, validateRuntimePluginManifest } from './manifest/validate'
import { resolveDefaultPluginEntry, validatePluginPackageJson } from './package-check'

export {
  checkPluginProject,
  createPluginTarball,
  packPluginDirectory,
  validatePluginPackageJson,
  type PackPluginResult,
  type PluginPackageCheckOptions,
  type PluginProjectCheckResult
} from './package-check'

export interface KanoVitePluginOptions {
  /** Override plugin source entry file (defaults to src/entry.ts or index.ts). */
  entry?: string
  /** Path to plugin.json relative to Vite root. Defaults to "plugin.json". */
  manifest?: string
  /** Emit sourcemaps in build output for Kano Dev Console stack mapping. Defaults to true. */
  sourcemap?: boolean | 'inline' | 'hidden'
  /** Allow non-stable semver tags during local experimental builds. Defaults to false. */
  allowPrereleaseVersion?: boolean
}

export interface KanoVitePlugin {
  name: string
  enforce?: 'pre' | 'post'
  apply?: 'build' | 'serve'
  config?: (
    config: Record<string, unknown>,
    env: { command: 'build' | 'serve'; mode: string }
  ) => Record<string, unknown> | Promise<Record<string, unknown>>
  configureServer?: (server: {
    middlewares: {
      use: (
        handler: (
          req: { url?: string; method?: string },
          res: {
            statusCode: number
            setHeader(name: string, value: string): void
            end(body?: string): void
          },
          next: () => void
        ) => void
      ) => void
    }
  }) => void
  resolveId?: (source: string) => string | null | undefined
  load?: (id: string) => string | Promise<string | null> | null | undefined
  generateBundle?: (
    options: unknown,
    bundle: Record<string, { type: string; fileName: string }>
  ) => void
}

const VIRTUAL_VUE_ID = '\0kano-plugin-host:vue'
const VIRTUAL_SDK_HOST_ID = '\0kano-plugin-host:sdk-host'
export const KANO_DEV_MANIFEST_ENDPOINT = '/__kano_plugin_manifest.json'

function createHostBridgeModule(globalKey: 'vue' | 'host', exportNames: readonly string[]): string {
  const lines = [
    `const mod = globalThis.__kanoPluginRuntimeModules?.[${JSON.stringify(globalKey)}];`,
    `if (!mod) throw new Error('Kano DevServer 模块需要在 Kano 客户端（开启插件开发者模式）中挂载运行');`
  ]
  exportNames.forEach((name, idx) => {
    if (name === 'default' || !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) return
    lines.push(`const _v${idx} = mod[${JSON.stringify(name)}]; export { _v${idx} as ${name} };`)
  })
  lines.push(
    "if (import.meta.hot) { import.meta.hot.on('vite:afterUpdate', () => { globalThis.dispatchEvent?.(new CustomEvent('kano:plugin-hmr-updated')); }); }"
  )
  lines.push('export default mod;')
  return lines.join('\n')
}

export async function importPeerFromProject<T = unknown>(
  root: string,
  specifier: string
): Promise<T> {
  const anchors = [
    resolve(root, 'package.json'),
    ...(process.env.KANO_PLUGIN_PEER_ANCHOR ? [resolve(process.env.KANO_PLUGIN_PEER_ANCHOR)] : []),
    resolve(process.cwd(), 'package.json')
  ]
  for (const anchor of anchors) {
    if (!existsSync(anchor)) continue
    try {
      const req = createRequire(anchor)
      const resolved = req.resolve(specifier)
      return (await import(pathToFileURL(resolved).href)) as T
    } catch {
      // try next anchor
    }
  }
  return (await import(specifier)) as T
}

async function detectViteMajor(root: string): Promise<number> {
  try {
    const viteMod = await importPeerFromProject<{ version?: string }>(root, 'vite')
    const major = Number(viteMod.version?.split('.')[0])
    return Number.isFinite(major) && major > 0 ? major : 8
  } catch {
    return 8
  }
}

async function loadVueExports(root: string): Promise<string[]> {
  const vueMod = await importPeerFromProject<Record<string, unknown>>(root, 'vue')
  return Object.keys(vueMod).filter((key) => key !== 'default' && key !== '__esModule')
}

function hasUserVitePlugin(plugins: unknown, name: string): boolean {
  if (!Array.isArray(plugins)) return false
  for (const item of plugins) {
    if (Array.isArray(item) && hasUserVitePlugin(item, name)) return true
    if (item && typeof item === 'object' && (item as { name?: string }).name === name) {
      return true
    }
  }
  return false
}

function findConfigFile(root: string, prefixes: string[]): string | null {
  for (const name of prefixes) {
    const candidate = resolve(root, name)
    if (existsSync(candidate)) return candidate
  }
  return null
}

async function resolveAutoPostcss(
  root: string,
  userConfig: Record<string, unknown>
): Promise<Record<string, unknown> | undefined> {
  const existingCss = userConfig.css as { postcss?: unknown } | undefined
  if (existingCss?.postcss) return undefined
  if (
    findConfigFile(root, [
      'postcss.config.js',
      'postcss.config.mjs',
      'postcss.config.cjs',
      'postcss.config.ts'
    ])
  ) {
    return undefined
  }
  const tailwindConfigPath = findConfigFile(root, [
    'tailwind.config.js',
    'tailwind.config.mjs',
    'tailwind.config.cjs',
    'tailwind.config.ts'
  ])
  if (!tailwindConfigPath) return undefined
  try {
    const twMod = await importPeerFromProject<{ default?: (cfg: unknown) => unknown }>(
      root,
      'tailwindcss'
    )
    const apMod = await importPeerFromProject<{ default?: () => unknown }>(root, 'autoprefixer')
    const tailwindcss = twMod.default ?? (twMod as unknown as (cfg: unknown) => unknown)
    const autoprefixer = apMod.default ?? (apMod as unknown as () => unknown)
    return {
      postcss: {
        plugins: [tailwindcss({ config: tailwindConfigPath }), autoprefixer()]
      }
    }
  } catch {
    return undefined
  }
}

function normalizePosixRel(value: string): string {
  return value.replace(/\\/g, '/').replace(/^\.\//, '')
}

/**
 * Official Vite plugin for Kano plugins.
 * Handles Vue SFC compilation, externalizing host-provided modules, CSS asset naming,
 * build-time manifest/dependency validation, and Vite DevServer HMR bridging with Kano.
 */
export function kanoPlugin(options: KanoVitePluginOptions = {}): KanoVitePlugin[] {
  let resolvedRoot = process.cwd()
  let resolvedEntry = ''
  let manifestPath = ''
  let currentCommand: 'build' | 'serve' = 'build'
  let cachedManifest: PluginManifest | undefined

  function readAndValidateManifest(root: string, isServe: boolean): PluginManifest {
    manifestPath = resolve(root, options.manifest ?? 'plugin.json')
    if (!existsSync(manifestPath)) {
      throw new Error(`[kano-plugin] 未找到清单文件: ${manifestPath}`)
    }
    const rawManifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const validation = validateRuntimePluginManifest(rawManifest)
    if (!validation.valid) {
      throw new Error(
        `[kano-plugin] plugin.json 校验失败:\n  - ${validation.errors.join('\n  - ')}`
      )
    }
    const manifest = asRuntimePluginManifest(rawManifest)

    const pkgPath = resolve(root, 'package.json')
    if (existsSync(pkgPath)) {
      const rawPkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
      const pkgValidation = validatePluginPackageJson(rawPkg, manifest, {
        requireStableVersion: !isServe && !options.allowPrereleaseVersion
      })
      if (pkgValidation.errors.length > 0) {
        throw new Error(
          `[kano-plugin] package.json 合规检查未通过:\n  - ${pkgValidation.errors.join('\n  - ')}`
        )
      }
    }
    cachedManifest = manifest
    return manifest
  }

  const corePlugin: KanoVitePlugin = {
    name: 'kano:plugin-sdk',
    enforce: 'pre',
    async config(userConfig, env) {
      currentCommand = env.command
      resolvedRoot = typeof userConfig.root === 'string' ? resolve(userConfig.root) : process.cwd()
      const manifest = readAndValidateManifest(resolvedRoot, env.command === 'serve')
      resolvedEntry = options.entry
        ? resolve(resolvedRoot, options.entry)
        : resolveDefaultPluginEntry(resolvedRoot)

      const autoCss = await resolveAutoPostcss(resolvedRoot, userConfig)

      if (env.command === 'serve') {
        return {
          ...(autoCss ? { css: autoCss } : {}),
          server: {
            host: '127.0.0.1',
            port: 5180,
            strictPort: false,
            cors: true,
            hmr: {
              overlay: false
            }
          },
          optimizeDeps: {
            exclude: ['vue', '@syncshio/kano-plugin-sdk', '@syncshio/kano-plugin-sdk/host']
          }
        }
      }

      const entryRel = normalizePosixRel(manifest.runtime.entry)
      const outDir = posix.dirname(entryRel) === '.' ? 'dist' : posix.dirname(entryRel)
      const entryFileName = posix.basename(entryRel)
      const styleFileName = manifest.runtime.style
        ? posix.basename(normalizePosixRel(manifest.runtime.style))
        : 'style.css'

      const bundlerOptions = {
        external: ['vue', '@syncshio/kano-plugin-sdk/host'],
        output: {
          assetFileNames: (assetInfo: { name?: string; names?: string[] }) => {
            const names = assetInfo.names ?? (assetInfo.name ? [assetInfo.name] : [])
            return names.some((n) => n.endsWith('.css')) ? styleFileName : '[name][extname]'
          }
        }
      }
      const viteMajor = await detectViteMajor(resolvedRoot)

      return {
        ...(autoCss ? { css: autoCss } : {}),
        define: {
          'process.env.NODE_ENV': '"production"'
        },
        build: {
          target: 'es2022',
          outDir,
          emptyOutDir: true,
          cssCodeSplit: false,
          sourcemap: options.sourcemap ?? true,
          lib: {
            entry: resolvedEntry,
            formats: ['es'],
            fileName: () => entryFileName
          },
          ...(viteMajor >= 8
            ? { rolldownOptions: bundlerOptions }
            : { rollupOptions: bundlerOptions })
        }
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = req.url?.split('?')[0]
        if (pathname !== KANO_DEV_MANIFEST_ENDPOINT) {
          next()
          return
        }
        try {
          const manifest = readAndValidateManifest(resolvedRoot, true)
          const relEntry = resolvedEntry
            .slice(resolvedRoot.length)
            .replace(/\\/g, '/')
            .replace(/^\/+/, '')
          res.statusCode = 200
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(
            JSON.stringify({
              manifest,
              entryPath: `/${relEntry}`,
              sourceRoot: resolvedRoot
            })
          )
        } catch (error) {
          res.statusCode = 400
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(
            JSON.stringify({
              error: error instanceof Error ? error.message : String(error)
            })
          )
        }
      })
    },
    resolveId(source) {
      const privatePrefix = '@' + 'renderer/'
      if (source.startsWith(privatePrefix)) {
        throw new Error(
          `[kano-plugin] 禁止导入宿主私有模块 "${source}"。请改用 "@syncshio/kano-plugin-sdk" 或 "@syncshio/kano-plugin-sdk/host"`
        )
      }
      if (currentCommand === 'serve') {
        if (source === 'vue') return VIRTUAL_VUE_ID
        if (source === '@syncshio/kano-plugin-sdk/host') return VIRTUAL_SDK_HOST_ID
      }
      return null
    },
    async load(id) {
      if (id === VIRTUAL_VUE_ID) {
        const vueExports = await loadVueExports(resolvedRoot)
        return createHostBridgeModule('vue', vueExports)
      }
      if (id === VIRTUAL_SDK_HOST_ID) {
        return createHostBridgeModule('host', HOST_EXPORTS)
      }
      return null
    },
    generateBundle(_outputOptions, bundle) {
      const manifest = cachedManifest
      if (!manifest) return
      const emittedCss = Object.values(bundle).find(
        (item) => item.type === 'asset' && item.fileName.endsWith('.css')
      )
      if (emittedCss && !manifest.runtime.style) {
        const suggested = `./${posix.join(
          posix.dirname(normalizePosixRel(manifest.runtime.entry)),
          basename(emittedCss.fileName)
        )}`
        throw new Error(
          `[kano-plugin] 构建生成了样式文件 "${emittedCss.fileName}"，但 plugin.json 未声明 runtime.style。请在 plugin.json 的 runtime 中添加 "style": "${suggested}"`
        )
      }
      if (manifest.runtime.style && dirname(manifest.runtime.style)) {
        // valid style declaration
      }
    }
  }

  return [corePlugin]
}

export default kanoPlugin
