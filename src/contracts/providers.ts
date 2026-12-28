import type { PluginApi } from '../api/types'
import type { AppContext, AppInstance } from './app-context'
import type { GitInfo, LaunchEntry, LaunchPreset, LaunchRuleContext } from './launch'
import type { LaunchFacts, LaunchStrategy } from './launch-pipeline'
import type { CliArgument, ParamDefinition, ParamGroup, ParamRule } from './params'

/** Python apps default to an optional requirements.txt in the application directory. */
export interface PythonDependencySpec {
  files?: Array<{ path: string; optional?: boolean }>
  /** Requirements in each enabled immediate child; paths are relative to the application. */
  directories?: Array<{
    path: string
    requirements?: string
    exclude?: string[]
    disabled_suffix?: string
  }>
  /** Explicit PEP 508 package requirements managed outside requirements files. */
  packages?: string[]
}

export interface LaunchProvider {
  /** Application settings outside launch presets, preserved when applying or resetting a preset. */
  persistentParams?: string[]
  entry: LaunchEntry
  dependencies?:
    PythonDependencySpec | false | ((facts: LaunchFacts) => PythonDependencySpec | false)
  groups?: ParamGroup[]
  params?: ParamDefinition[]
  presets?: LaunchPreset[]
  /** Overrides applied to the detached planning input for a single start. */
  startOptions?: { id: string; label: string; params: Record<string, unknown> }[]
  rules?: ParamRule[]
  ownedArgs?: string[]
  extraArgs?: { param: string; target: 'argv' | { env: string } }
  resolveParams?(ctx: LaunchRuleContext): Record<string, unknown>
  bindings?(ctx: LaunchRuleContext): { args?: CliArgument[]; env?: Record<string, string> }
  getWebViewUrl?(params: Record<string, unknown>): string
  detectFork?(repo: GitInfo): string | undefined
  strategy?: LaunchStrategy
}

export interface ModelInfo {
  id: string
  name: string
  fileName: string
  categoryId: string
  path: string
  fullPath: string
  size: number
  sizeFormatted: string
  createdAt?: string
  modifiedAt?: string
  metadata?: Record<string, unknown>
  thumbnail?: string
}

export type ModelAction = 'open-folder' | 'delete' | 'rename' | 'move' | 'copy' | 'show-info'

export interface ModelActionDefinition {
  id: ModelAction | string
  label: string
  icon: string
  danger?: boolean
  confirm?: boolean
  confirmMessage?: string
}

export interface ModelCategoryDef {
  /** Additional absolute scan directories on the same executor. Downloads use paths. */
  sharedPaths?: string[]
  /** Execution-server base for relative category paths; defaults to the registered application path. */
  basePath?: string
  /** Model market types accepted by this directory. Omitted categories are not download targets. */
  marketTypes?: import('./model-market').ModelType[]
  id: string
  label: string
  icon?: string
  paths: string[]
  extensions: string[]
  description?: string
}

export interface ModelProvider {
  resolveCategoryLocation?(
    app: Pick<AppContext, 'path' | 'params'>,
    category: ModelCategoryDef
  ): Pick<ModelCategoryDef, 'paths' | 'basePath' | 'sharedPaths'>
  /** Model path and companion launch parameters committed together when the user selects a model. */
  launchModel?: { pathParam: string; params?: Record<string, unknown> }
  categories?: ModelCategoryDef[]
  getActions?(): ModelActionDefinition[]
  executeAction?(ctx: AppContext, model: ModelInfo, action: string, api: PluginApi): Promise<void>
}

export interface PresetVersion {
  id: string
  label: string
  description?: string
  branch?: string
  tag?: string
  commit?: string
  recommended?: boolean
  badge?: string
  badgeType?: 'primary' | 'success' | 'warning' | 'danger'
}

export interface VersionPreset {
  id: string
  name: string
  description?: string
  branch: string
  commit?: string
  isRecommended?: boolean
}

export interface RecommendedRemote {
  id: string
  name: string
  url: string
  description?: string
  isDefault?: boolean
}

export interface GitVersionProvider {
  kind: 'git'
  presets?: VersionPreset[]
  recommendedRemotes?: RecommendedRemote[]
  defaultBranch?: string
  getRecommendedVersion?(): { branch?: string; tag?: string }
  getRepository?(): string
  getPresetVersions?(): PresetVersion[]
  getChangelogUrl?(): string
}

/** Declarative, prebuilt releases; no Git checkout or Python environment is needed. */
export type BinaryVersionProvider = {
  kind: 'binary'
  executableParam: string
  defaultExecutable?: string
} & (
  | { source: { type: 'github'; repository: string }; variants: BinaryVariant[] }
  | { source: CustomBinarySource; variants: BinaryTarget[] }
)

export interface BinaryTarget {
  id: string
  label: string
  os: string
  arch: string
}

export interface CustomBinarySource {
  type: 'custom'
  /** Return up to 30 releases per page, or only the requested exact version. */
  listReleases(query: { page: number; version?: string }, api: PluginApi): Promise<BinaryRelease[]>
  resolveInstallPlan(
    input: { app: AppInstance; release: BinaryRelease; variant: BinaryTarget },
    api: PluginApi
  ): Promise<BinaryInstallFiles>
}

export interface BinaryInstallFiles {
  /** Relative to the extracted release directory. */
  executable: string
  archives: {
    name: string
    url: string
    sha256: string
    format: 'zip' | 'tar.gz'
    stripComponents?: number
  }[]
}

export interface BinaryVariant extends BinaryTarget {
  /** Relative path inside the extracted release directory. */
  executable: string
  archives: Array<{
    /** Exact release asset name; {version} expands to the release tag. */
    name: string
    format: 'zip' | 'tar.gz'
    stripComponents?: number
  }>
}

export interface BinaryRelease {
  version: string
  label: string
  url: string
  prerelease: boolean
  assets: Array<{ name: string; url: string; sha256: string; size: number }>
}

export interface BinaryInstalledVersion {
  version: string
  variant: string
  executable: string
  executableParam: string
  source: string
}

/** An application-local npm package, installed with the application's selected Node. */
export interface NpmVersionProvider {
  kind: 'npm'
  packageName: string
  registry?: string
}

export interface NpmRelease {
  version: string
  tags: string[]
  nodeEngine?: string
  deprecated?: string
}

export interface NpmInstalledVersion {
  packageName: string
  version: string
  registry: string
}

export interface NpmPackageState extends NpmInstalledVersion {
  managed: boolean
  recordedVersion?: string
}

export type VersionProvider = GitVersionProvider | BinaryVersionProvider | NpmVersionProvider

export interface PythonCandidate {
  path: string
  label?: string
  priority?: number
  isVenv?: boolean
}

export interface PythonDetectResult {
  path: string
  version: string
  isVenv: boolean
  source: string
  meetsRequirements: boolean
}

export interface ExtensionInfo {
  id: string
  name: string
  description?: string
  path: string
  relativePath: string
  isGitRepo: boolean
  gitRemoteUrl?: string
  gitBranch?: string
  gitCommit?: string
  gitCommitShort?: string
  hasUpdates?: boolean
  version?: string
  author?: string
  homepage?: string
  tags?: string[]
  enabled: boolean
  lastUpdated?: string
}

export type ExtensionToggleResult = Partial<ExtensionInfo>

export interface ExtensionResetImpactFile {
  path: string
  staging: string
  worktree: string
  reason: string
}

export interface ExtensionUpdateResult {
  updated: boolean
  requiresConfirmation: boolean
  impactFiles: ExtensionResetImpactFile[]
  localCommit: string
  remoteCommit: string
  branch: string
  remoteName: string
}

export interface ExtensionCheckUpdatesProgress {
  extensionId?: string
  checked: number
  total: number
  hasUpdates?: boolean
  error?: unknown
}

export interface ExtensionCheckUpdatesOptions {
  onProgress?: (progress: ExtensionCheckUpdatesProgress) => void
}

export interface ExtensionMarketItem {
  id: string
  name: string
  description: string
  gitUrl: string
  author?: string
  stars?: number
  tags?: string[]
  homepage?: string
  thumbnail?: string
  installed?: boolean
  branch?: string
}

export interface ExtensionMarketSource {
  id: string
  name: string
  url: string
  description?: string
  type?: 'json' | 'csv' | 'custom'
  transform?: (data: unknown) => unknown[]
}

export interface ExtensionConfig {
  directory: string
  supportsToggle: boolean
  ignoreDirs?: string[]
}

export interface ExtensionProvider {
  resolveBasePath?(app: AppContext, api: PluginApi): string
  parseLoadReport?(
    logs: readonly string[],
    api: PluginApi
  ): {
    loaded: number
    failures: { name: string; path: string; reason: string }[]
  } | null
  getConfig?(api: PluginApi): ExtensionConfig
  scanExtensions?(ctx: AppContext, api: PluginApi): Promise<ExtensionInfo[]>
  installExtension?(
    ctx: AppContext,
    gitUrl: string,
    branch: string | undefined,
    api: PluginApi
  ): Promise<ExtensionInfo>
  updateExtension?(
    ctx: AppContext,
    extensionId: string,
    options: { allowDirty?: boolean } | undefined,
    api: PluginApi
  ): Promise<ExtensionUpdateResult | void>
  uninstallExtension?(ctx: AppContext, extensionId: string, api: PluginApi): Promise<void>
  toggleExtension?(
    ctx: AppContext,
    extensionId: string,
    enabled: boolean,
    api: PluginApi
  ): Promise<ExtensionToggleResult | void>
  getMarketplace?(ctx: AppContext, api: PluginApi): Promise<ExtensionMarketItem[]>
  checkUpdates?(
    ctx: AppContext,
    extensionIds: string[] | undefined,
    options: ExtensionCheckUpdatesOptions | undefined,
    api: PluginApi
  ): Promise<Map<string, boolean>>
  onInstalled?(ctx: AppContext, extension: ExtensionInfo, api: PluginApi): Promise<void>
  onUpdated?(ctx: AppContext, extension: ExtensionInfo, api: PluginApi): Promise<void>
}

export interface ExtensionMarketProvider {
  sources: ExtensionMarketSource[]
  transform?: (data: unknown) => unknown[]
}
