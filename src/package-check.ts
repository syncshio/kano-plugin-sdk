import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import type { PluginManifest } from './manifest/plugin-manifest'
import { asRuntimePluginManifest, validateRuntimePluginManifest } from './manifest/validate'

export const MAX_PLUGIN_ARCHIVE_BYTES = 32 * 1024 * 1024
export const MAX_PLUGIN_EXPANDED_BYTES = 128 * 1024 * 1024
export const MAX_PLUGIN_FILE_COUNT = 512

export interface PluginPackageCheckOptions {
  /** Also check built files declared in runtime.entry / runtime.style. */
  requireDist?: boolean
  /** Require strict major.minor.patch version without prerelease tags. Defaults to true. */
  requireStableVersion?: boolean
}

export interface PluginProjectCheckResult {
  valid: boolean
  errors: string[]
  warnings: string[]
  manifest?: PluginManifest
  packageJson?: Record<string, unknown>
}

function isStableVersion(value: unknown): value is string {
  return typeof value === 'string' && /^\d+\.\d+\.\d+$/.test(value)
}

function normalizeManifestAssetPath(value: string): string {
  return value.replace(/^\.\//, '')
}

export function validatePluginPackageJson(
  pkg: unknown,
  manifest?: PluginManifest,
  options: { requireStableVersion?: boolean } = {}
): { errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  const requireStable = options.requireStableVersion !== false

  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) {
    return { errors: ['package.json 必须是一个 JSON 对象'], warnings }
  }
  const record = pkg as Record<string, unknown>
  if (typeof record.name !== 'string' || !record.name.trim()) {
    errors.push('package.json 缺少有效的 "name" 字段')
  }
  if (typeof record.version !== 'string' || !record.version.trim()) {
    errors.push('package.json 缺少有效的 "version" 字段')
  } else if (requireStable && !isStableVersion(record.version)) {
    errors.push(`package.json 的 version "${record.version}" 必须为稳定版本格式 major.minor.patch`)
  }

  if (manifest) {
    if (record.version !== manifest.version) {
      errors.push(
        `版本号不一致：package.json 为 "${String(record.version)}"，而 plugin.json 为 "${manifest.version}"`
      )
    }
    if (requireStable && !isStableVersion(manifest.version)) {
      errors.push(
        `plugin.json 的 version "${manifest.version}" 必须为稳定版本格式 major.minor.patch`
      )
    }
  }

  const deps = record.dependencies
  if (deps && typeof deps === 'object' && Object.keys(deps as Record<string, unknown>).length > 0) {
    errors.push(
      `package.json 不允许声明非空 "dependencies"（检测到: ${Object.keys(deps as Record<string, unknown>).join(', ')}）。请移入 devDependencies 并由 Vite 打包进 dist/`
    )
  }

  const optDeps = record.optionalDependencies
  if (
    optDeps &&
    typeof optDeps === 'object' &&
    Object.keys(optDeps as Record<string, unknown>).length > 0
  ) {
    errors.push('package.json 不允许声明非空 "optionalDependencies"')
  }

  const peerDeps = record.peerDependencies
  if (peerDeps && typeof peerDeps === 'object') {
    const unsupportedPeers = Object.keys(peerDeps as Record<string, unknown>).filter(
      (key) => key !== 'vue'
    )
    if (unsupportedPeers.length > 0) {
      errors.push(
        `package.json 的 "peerDependencies" 仅允许声明 "vue"，不支持: ${unsupportedPeers.join(', ')}`
      )
    }
  }

  const pkgKeywords = Array.isArray(record.keywords) ? record.keywords : []
  if (!record.private && !pkgKeywords.includes('kano-plugin')) {
    warnings.push(
      'package.json 的 keywords 未包含 "kano-plugin"，发布后将无法在插件市场搜索中被发现'
    )
  }
  if (manifest && !record.private && !manifest.keywords?.includes('kano-plugin')) {
    warnings.push('plugin.json 的 keywords 未包含 "kano-plugin"，建议补充以支持插件市场分类检索')
  }
  if (manifest && !manifest.engines?.pluginSdk) {
    warnings.push('建议在 plugin.json 中显式声明 engines.pluginSdk（例如 "^1.3.0"）')
  }

  return { errors, warnings }
}

export async function checkPluginProject(
  pluginRoot: string,
  options: PluginPackageCheckOptions = {}
): Promise<PluginProjectCheckResult> {
  const root = resolve(pluginRoot)
  const errors: string[] = []
  const warnings: string[] = []

  const manifestFile = join(root, 'plugin.json')
  const packageFile = join(root, 'package.json')
  let rawManifest: unknown
  let rawPkg: unknown

  if (!existsSync(manifestFile)) {
    errors.push(`未找到插件清单文件: ${manifestFile}`)
  } else {
    try {
      rawManifest = JSON.parse(readFileSync(manifestFile, 'utf8'))
    } catch (error) {
      errors.push(
        `plugin.json JSON 解析失败: ${error instanceof Error ? error.message : String(error)}`
      )
    }
  }

  if (!existsSync(packageFile)) {
    errors.push(`未找到 package.json: ${packageFile}`)
  } else {
    try {
      rawPkg = JSON.parse(readFileSync(packageFile, 'utf8'))
    } catch (error) {
      errors.push(
        `package.json JSON 解析失败: ${error instanceof Error ? error.message : String(error)}`
      )
    }
  }

  let manifest: PluginManifest | undefined
  if (rawManifest !== undefined) {
    const manifestValidation = validateRuntimePluginManifest(rawManifest)
    if (!manifestValidation.valid) {
      errors.push(...manifestValidation.errors.map((msg) => `plugin.json 校验失败: ${msg}`))
    } else {
      manifest = asRuntimePluginManifest(rawManifest)
    }
  }

  if (rawPkg !== undefined) {
    const pkgCheck = validatePluginPackageJson(rawPkg, manifest, {
      requireStableVersion: options.requireStableVersion
    })
    errors.push(...pkgCheck.errors)
    warnings.push(...pkgCheck.warnings)
  }

  if (options.requireDist && manifest) {
    const entryPath = resolve(root, normalizeManifestAssetPath(manifest.runtime.entry))
    if (!existsSync(entryPath)) {
      errors.push(`缺少构建入口产物 "${manifest.runtime.entry}"（请先运行构建）`)
    }
    if (manifest.runtime.style) {
      const stylePath = resolve(root, normalizeManifestAssetPath(manifest.runtime.style))
      if (!existsSync(stylePath)) {
        errors.push(
          `plugin.json 声明了 runtime.style "${manifest.runtime.style}"，但对应文件不存在`
        )
      }
    } else {
      const defaultStyle = resolve(root, 'dist/style.css')
      if (existsSync(defaultStyle)) {
        errors.push(
          '检测到构建生成了 dist/style.css，但 plugin.json 未声明 "runtime.style": "./dist/style.css"，样式在宿主中将不会加载'
        )
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    manifest,
    packageJson: (rawPkg as Record<string, unknown> | undefined) ?? undefined
  }
}

function buildPaxRecord(key: string, value: string): Buffer {
  const body = `${key}=${value}\n`
  let length = Buffer.byteLength(body) + 3
  while (true) {
    const candidate = `${length} ${body}`
    const actual = Buffer.byteLength(candidate)
    if (actual === length) {
      return Buffer.from(candidate, 'utf8')
    }
    length = actual
  }
}

function writeOctal(header: Buffer, offset: number, length: number, value: number): void {
  header.write(value.toString(8).padStart(length - 1, '0') + '\0', offset, length)
}

function finalizeTarHeader(header: Buffer): void {
  header.fill(32, 148, 156)
  header.write('ustar\0', 257)
  header.write('00', 263)
  let sum = 0
  for (let i = 0; i < 512; i++) sum += header[i]
  header.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8)
}

export function createPluginTarball(files: ReadonlyMap<string, Uint8Array>): Uint8Array {
  const chunks: Buffer[] = []
  for (const [relPath, content] of files) {
    const archivePath = `package/${relPath.replace(/\\/g, '/').replace(/^\.\//, '')}`
    const pathBytes = Buffer.byteLength(archivePath, 'utf8')
    if (pathBytes > 100 || /[^\x20-\x7e]/.test(archivePath)) {
      const paxData = buildPaxRecord('path', archivePath)
      const paxHeader = Buffer.alloc(512)
      paxHeader.write('PaxHeader/entry', 0, 100)
      writeOctal(paxHeader, 100, 8, 0o644)
      writeOctal(paxHeader, 108, 8, 0)
      writeOctal(paxHeader, 116, 8, 0)
      writeOctal(paxHeader, 124, 12, paxData.length)
      writeOctal(paxHeader, 136, 12, 0)
      paxHeader[156] = 120 // 'x' PAX extended header
      finalizeTarHeader(paxHeader)
      chunks.push(paxHeader, paxData, Buffer.alloc((512 - (paxData.length % 512)) % 512))
    }

    const header = Buffer.alloc(512)
    header.write(archivePath.slice(0, 100), 0, 100)
    writeOctal(header, 100, 8, 0o644)
    writeOctal(header, 108, 8, 0)
    writeOctal(header, 116, 8, 0)
    writeOctal(header, 124, 12, content.length)
    writeOctal(header, 136, 12, 0)
    header[156] = 48 // '0' regular file
    finalizeTarHeader(header)
    chunks.push(header, Buffer.from(content), Buffer.alloc((512 - (content.length % 512)) % 512))
  }
  chunks.push(Buffer.alloc(1024))
  return gzipSync(Buffer.concat(chunks))
}

async function collectFiles(root: string, relDir: string, out: Map<string, Buffer>): Promise<void> {
  const target = resolve(root, relDir)
  if (!existsSync(target)) return
  const info = await stat(target)
  if (info.isFile()) {
    const normalized = relative(root, target).replace(/\\/g, '/')
    if (!normalized.endsWith('.map')) {
      out.set(normalized, await readFile(target))
    }
    return
  }
  const entries = await readdir(target, { withFileTypes: true })
  for (const entry of entries) {
    const childRel = relDir ? `${relDir}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      await collectFiles(root, childRel, out)
    } else if (entry.isFile() && !entry.name.endsWith('.map')) {
      out.set(childRel.replace(/\\/g, '/'), await readFile(resolve(root, childRel)))
    }
  }
}

export interface PackPluginResult {
  outputPath: string
  bytes: number
  fileCount: number
  sha512Integrity: string
  files: string[]
}

export async function packPluginDirectory(
  pluginRoot: string,
  outputPath?: string
): Promise<PackPluginResult> {
  const root = resolve(pluginRoot)
  const check = await checkPluginProject(root, { requireDist: true, requireStableVersion: true })
  if (!check.valid || !check.manifest || !check.packageJson) {
    throw new Error(check.errors.join('\n'))
  }

  const files = new Map<string, Buffer>()
  files.set('package.json', await readFile(join(root, 'package.json')))
  files.set('plugin.json', await readFile(join(root, 'plugin.json')))

  const declaredFiles = Array.isArray(check.packageJson.files)
    ? (check.packageJson.files as unknown[]).filter(
        (item): item is string => typeof item === 'string'
      )
    : ['dist', 'README.md', 'LICENSE']

  for (const pattern of declaredFiles) {
    const clean = pattern.replace(/^\.\//, '').replace(/\/+$/, '')
    if (!clean || clean === 'package.json' || clean === 'plugin.json') continue
    await collectFiles(root, clean, files)
  }
  for (const docName of ['README.md', 'LICENSE']) {
    if (!files.has(docName) && existsSync(join(root, docName))) {
      files.set(docName, await readFile(join(root, docName)))
    }
  }

  if (files.size > MAX_PLUGIN_FILE_COUNT) {
    throw new Error(`插件归档包含 ${files.size} 个文件，超过上限 ${MAX_PLUGIN_FILE_COUNT}`)
  }

  let totalExpanded = 0
  for (const buf of files.values()) {
    totalExpanded += buf.length
  }
  if (totalExpanded > MAX_PLUGIN_EXPANDED_BYTES) {
    throw new Error(`插件展开体积过大（${totalExpanded} bytes），上限为 128 MiB`)
  }

  const tarball = createPluginTarball(files)
  if (tarball.length > MAX_PLUGIN_ARCHIVE_BYTES) {
    throw new Error(`插件归档体积过大（${tarball.length} bytes），上限为 32 MiB`)
  }

  const pkgName = String(check.packageJson.name).replace(/^@/, '').replace(/\//g, '-')
  const defaultName = `${pkgName}-${check.manifest.version}.tgz`
  const resolvedOut = outputPath ? resolve(root, outputPath) : resolve(root, defaultName)
  await mkdir(dirname(resolvedOut), { recursive: true })
  await writeFile(resolvedOut, tarball)

  const sha512 = createHash('sha512').update(tarball).digest('base64')
  return {
    outputPath: resolvedOut,
    bytes: tarball.length,
    fileCount: files.size,
    sha512Integrity: `sha512-${sha512}`,
    files: [...files.keys()].sort()
  }
}

export function resolveDefaultPluginEntry(pluginRoot: string): string {
  const candidates = ['src/entry.ts', 'src/index.ts', 'index.ts', 'src/entry.js', 'index.js']
  for (const candidate of candidates) {
    const full = resolve(pluginRoot, candidate)
    if (existsSync(full)) return full
  }
  return resolve(pluginRoot, 'src/entry.ts')
}

export function formatArchiveSummary(result: PackPluginResult): string {
  return `${basename(result.outputPath)} (${result.fileCount} files, ${(result.bytes / 1024).toFixed(1)} KiB)`
}
