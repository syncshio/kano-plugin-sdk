import type { AppContext } from '../contracts/app-context'
import type { LaunchRuleContext } from '../contracts/launch'
import type {
  LaunchFacts,
  LaunchRuntimeFacts,
  LaunchCompilationResult,
  LaunchCheckResult,
  LaunchSelection,
  LaunchResolvedBackendCandidate
} from '../contracts/launch-pipeline'
import type {
  LaunchProvider,
  ExtensionConfig,
  ExtensionInfo,
  ExtensionToggleResult,
  ExtensionMarketItem
} from '../contracts/providers'
interface FsEntry {
  name: string
  is_dir: boolean
  size: number
  mod_time?: string
}

interface FsStat {
  size: number
  is_dir: boolean
  mod_time: string
}

interface HttpResponse {
  status_code: number
  headers: Record<string, string>
  body: string
}
export interface PythonProbeResult {
  probe: string
  success: boolean
  details?: Record<string, unknown>
  stdout?: string
  stderr?: string
  error?: string
  duration_ms: number
}
interface FsTextFile {
  content: string
  version: string
}
interface RequestOptions {
  headers?: Record<string, string>
  timeout?: number
  no_redirect?: boolean
}
export interface HttpStreamOptions {
  url: string
  method?: 'GET' | 'POST'
  headers?: Record<string, string>
  body?: string
  /** Overall deadline in seconds, including inference. Defaults to ten minutes. */
  timeout?: number
}
export interface HttpMultipartFile {
  field: string
  filename: string
  content_type?: string
  data_base64: string
}
export interface HttpPostFormOptions extends Omit<RequestOptions, never> {
  fields?: Record<string, string>
  files?: HttpMultipartFile[]
}
export interface HttpWebSocketOptions {
  url: string
  headers?: Record<string, string>
  /** Handshake timeout in seconds. Defaults to 15, max 60. */
  timeout?: number
  /** Minimum interval in milliseconds between forwarded binary frames. Defaults to 150. */
  binaryMinIntervalMs?: number
  /** Maximum binary frame size in bytes to forward. Defaults to 2 MiB. */
  maxBinaryBytes?: number
}
export interface HttpWebSocketHandlers {
  onOpen?: () => void
  onText?: (data: string) => void
  onBinary?: (base64Data: string) => void
  onClose?: () => void
  onError?: (error: Error) => void
}
export interface ExtensionBatchResult {
  installed: ExtensionInfo[]
  failures: Array<{ name: string; error: string }>
  dependenciesError?: string
}
interface LaunchParamBuildResult {
  args: string[]
  env: Record<string, string>
  warnings: string[]
}

interface LaunchProviderCompileState {
  ctx: LaunchRuleContext
  build: LaunchParamBuildResult
}
export interface LaunchHelpers {
  resolvePath(base: string, path: string): string
  isWindowsPlatform(platform?: string): boolean
  selectLaunchCapability(
    facts: Pick<LaunchFacts, 'capabilities' | 'selection'>,
    selection?: LaunchSelection
  ): LaunchResolvedBackendCandidate | undefined
  parseShellArgs(input: string): { args: string[]; error?: string }
  getRuntimePackageVersion(runtime: LaunchRuntimeFacts, ...names: string[]): string | undefined
  getPythonProbeDetails(probe?: PythonProbeResult): Record<string, unknown> | undefined
  buildLocalWebviewUrl(options: {
    host?: unknown
    port?: unknown
    defaultHost?: string
    defaultPort: number
  }): string
  createLaunchCheck(
    id: string,
    stage: LaunchCheckResult['stage'],
    passed: boolean,
    severity: LaunchCheckResult['severity'],
    message: string,
    suggestion?: string,
    actions?: LaunchCheckResult['actions']
  ): LaunchCheckResult
}
export interface PluginFsApi {
  mediaFileUrl(
    path: string,
    modified?: string,
    variant?: 'thumbnail',
    options?: { edge?: number; rev?: string | number }
  ): string
  readPngMetadata(
    path: string,
    modified?: string,
    signal?: AbortSignal
  ): Promise<Record<string, string>>
  downloadToLocal(path: string): Promise<string | null>
  trash(path: string): Promise<void>
  createFile(path: string): Promise<void>
  readTextFile(path: string): Promise<FsTextFile>
  saveTextFile(path: string, content: string, expectedVersion: string): Promise<FsTextFile>
  listDir(path: string): Promise<FsEntry[]>
  exists(path: string): Promise<boolean>
  isDir(path: string): Promise<boolean>
  stat(path: string): Promise<FsStat>
  removeOldBinary(appId: string, path: string, executable: string, current: string): Promise<void>
  removeDir(path: string): Promise<void>
  removeFile(path: string): Promise<void>
  rename(oldPath: string, newPath: string): Promise<void>
  mkdir(path: string): Promise<void>
  readFile(path: string): Promise<string>
  writeFile(path: string, content: string): Promise<void>
  fileContains(path: string, pattern: string, useRegex?: boolean): Promise<boolean>
}
export interface PluginHttpApi {
  get(url: string, options?: RequestOptions): Promise<HttpResponse>
  postJson(url: string, body: unknown, options?: RequestOptions): Promise<HttpResponse>
  postForm(url: string, options: HttpPostFormOptions): Promise<HttpResponse>
  getJson<T = unknown>(url: string): Promise<T>
  stream(
    options: HttpStreamOptions,
    onData: (data: string) => void,
    signal?: AbortSignal
  ): Promise<void>
  websocket(
    options: HttpWebSocketOptions,
    handlers: HttpWebSocketHandlers,
    signal?: AbortSignal
  ): Promise<void>
}

export interface PluginLaunchTools extends LaunchHelpers {
  compileLaunchProvider(
    facts: LaunchFacts,
    provider: LaunchProvider,
    customize?: (
      state: LaunchProviderCompileState
    ) => LaunchParamBuildResult | Promise<LaunchParamBuildResult>
  ): Promise<LaunchCompilationResult>
  runRuntimeProbe(
    facts: LaunchFacts,
    probe: string,
    options?: { refresh?: boolean; timeoutMs?: number }
  ): Promise<PythonProbeResult | undefined>
  checkDuplicateExtensions(facts: LaunchFacts, relativeDir?: string): Promise<LaunchCheckResult[]>
  checkVCRuntime(id?: string): Promise<LaunchCheckResult[]>
  checkHttpPort(
    port: number,
    id?: string,
    host?: string,
    paramId?: string,
    protocol?: 'http' | 'https'
  ): Promise<LaunchCheckResult[]>
  checkPaths(
    requirements: Array<{
      id: string
      paths: string[]
      stage?: LaunchCheckResult['stage']
      successMessage: string
      failureMessage: string
      suggestion?: string
      actions?: LaunchCheckResult['actions']
    }>
  ): Promise<LaunchCheckResult[]>
}

export interface PluginGitCommit {
  hash: string
  short_hash?: string
  message?: string
  author?: string
  date?: string
}

export interface PluginGitRepoInfo {
  current_branch: string
  current_commit: PluginGitCommit | null
  remote_url: string
  is_dirty?: boolean
}

export interface PluginGitBatchRepoBasicInfoResult {
  path: string
  error?: string
  info?: {
    current_branch?: string
    current_commit?: PluginGitCommit | null
    remote_url?: string
  }
}

export interface PluginGitApi {
  clone(
    url: string,
    path: string,
    options?: { branch?: string; depth?: number; timeoutMs?: number }
  ): Promise<{ path: string; commit: PluginGitCommit }>
  checkout(path: string, ref: string, options?: { timeoutMs?: number }): Promise<PluginGitCommit>
  getRepoInfo(path: string, forceReload?: boolean): Promise<PluginGitRepoInfo>
  batchGetRepoBasicInfo(
    paths: string[],
    forceReload?: boolean
  ): Promise<PluginGitBatchRepoBasicInfoResult[]>
  fetch(path: string, options?: { timeoutMs?: number }): Promise<{ success: boolean }>
  pull(path: string, options?: { timeoutMs?: number }): Promise<PluginGitCommit>
  checkUpdates(path: string): Promise<{
    has_updates: boolean
    local_commit: string
    remote_commit: string
    behind: number
  }>
}

export interface PluginExecutionPlatform {
  os: 'windows' | 'linux' | 'macos'
  arch: string
  uvPath: string
}

export interface PluginPythonEnvironmentInfo {
  path: string
  version: string
  major: number
  minor: number
  patch: number
  is_64bit: boolean
  is_venv: boolean
  venv_base?: string
  site_packages?: string
  source?: string
  architecture?: string
}

export interface PluginPythonRuntimeFacts {
  environment: PluginPythonEnvironmentInfo
  packages: Array<{ name: string; version: string; location?: string }>
  torch?: {
    version?: string
    cuda_version?: string
    hip_version?: string
    xpu_version?: string
    supports_directml: boolean
    supports_ipex: boolean
  }
  onnxruntime?: {
    version?: string
    use_cuda: boolean
    cuda_version?: string
  }
  metadata?: Record<string, unknown>
}

export interface PluginPythonInstallEvent {
  status: 'running' | 'succeeded' | 'failed' | 'cancelled'
  stream?: 'stdout' | 'stderr' | 'system'
  progress?: number
  message: string
}

export interface PluginPythonAppEnvironment {
  appId: string
  appName: string
  appPath: string
  pythonPath: string
  packageIndexUrl?: string
}

export interface PluginPythonApi {
  probe(
    pythonPath: string,
    probe: string,
    options?: {
      timeoutMs?: number
      execution?: {
        working_dir: string
        environment: Readonly<Record<string, string>>
        inherit_env: boolean
      }
    }
  ): Promise<PythonProbeResult>
  freeze(pythonPath: string): Promise<string>
  syncFrozen(options: {
    pythonPath: string
    requirementsPath: string
    index?: string
    timeoutMs?: number
  }): Promise<void>
  listPackages(pythonPath: string): Promise<Array<{ name: string; version: string }>>
  getAppEnvironment(appId: string): Promise<PluginPythonAppEnvironment | null>
  getExecutionPlatform(): Promise<PluginExecutionPlatform>
  getRuntimeFacts(pythonPath: string): Promise<PluginPythonRuntimeFacts>
  installWithArgs(options: {
    pythonPath: string
    arguments: string[]
    onProgress?: (event: PluginPythonInstallEvent) => void
    signal?: AbortSignal
  }): Promise<void>
  uninstallPackage(pythonPath: string, packageName: string): Promise<void>
}

export interface PluginExtensionsApi {
  toggle(appId: string, extensionId: string, enabled: boolean): Promise<void>
  defaultScan(
    ctx: AppContext,
    config: ExtensionConfig,
    options?: { strict?: boolean }
  ): Promise<ExtensionInfo[]>
  defaultToggle(
    ctx: AppContext,
    config: ExtensionConfig,
    extensionId: string,
    enabled: boolean
  ): Promise<ExtensionToggleResult>
  installBatch(
    appId: string,
    packages: ExtensionMarketItem[],
    onProgress?: (text: string) => void
  ): Promise<ExtensionBatchResult>
}
