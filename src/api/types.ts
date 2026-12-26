import type {
  PluginHttpApi,
  PluginFsApi,
  PluginGitApi,
  PluginPythonApi,
  PluginExtensionsApi,
  PluginLaunchTools
} from './launch-tools'
import type { ModelInfoFromBackend } from '../contracts/models'
import type { PluginGalleryApi } from '../contracts/gallery'
import type { AppLifecycleEventMap } from '../contracts/app-lifecycle'
import type { PluginSessionsApi } from '../contracts/session'
import type {
  PluginAppsApi,
  PluginBoundApp,
  PluginContributeApi,
  PluginServicesApi,
  PluginSettingsApi,
  PluginTasksApi
} from './contributions'

export interface PluginSubscriptionToken {
  id: string
  dispose(): void
}

export interface PluginHardwareGpuSnapshot {
  id: string
  name: string
  vendor?: 'nvidia' | 'amd' | 'intel' | 'apple' | 'cpu' | 'unknown'
  vramUsedBytes: number | null
  vramTotalBytes: number | null
  vramUsedPercent: number | null
  utilizationPercent?: number
  temperatureC?: number
  powerWatts?: number
}

/** Missing measurements are null; measured zero values are preserved. */
export interface PluginHardwareSnapshot {
  serverId: string
  serverName: string
  isRemote: boolean
  connected: boolean
  /** Unix timestamp in milliseconds of the last successful sample. */
  updatedAt: number
  cpuPercent: number | null
  memory: { usedBytes: number | null; totalBytes: number | null; usedPercent: number | null }
  gpus: PluginHardwareGpuSnapshot[]
}

/** Requires permissions.systemMetrics. Observers share the current server's sampler. */
export interface PluginSystemApi {
  getSnapshot(): PluginHardwareSnapshot | null
  /** Delivers the cached sample (or null) immediately, then subsequent changes. */
  observeHardware(
    listener: (snapshot: PluginHardwareSnapshot | null) => void
  ): PluginSubscriptionToken
  refresh(): Promise<void>
}

export interface PluginMetaApi {
  isRemoteServer(): boolean
  getPluginId(): string
  getPluginVersion(): string
  getKanoVersion(): string
}

/** Internal escape hatch restricted to verified official plugins. */
export interface PluginRpcApi {
  request<T = unknown>(
    method: string,
    params?: unknown,
    options?: { timeoutMs?: number; retryAfterDispatch?: boolean }
  ): Promise<T>
  subscribe(method: string, handler: (params: unknown) => void): PluginSubscriptionToken
}

export interface PluginStorageApi {
  get<T = unknown>(key: string): Promise<T | null>
  set<T = unknown>(key: string, value: T): Promise<void>
  delete(key: string): Promise<void>
  namespace(scopeId: string): PluginStorageApi
}

export interface PluginShellApi {
  openExternal(url: string): Promise<void>
  openFolder(path: string): Promise<void>
  showItemInFolder(path: string): void
}

export interface PluginEventsApi {
  emit<T = unknown>(event: string, payload: T): void
  on<T = unknown>(event: string, handler: (payload: T) => void): PluginSubscriptionToken
}

export interface PluginAppLifecycleApi {
  on<TEvent extends keyof AppLifecycleEventMap>(
    event: TEvent,
    handler: (payload: AppLifecycleEventMap[TEvent]) => void
  ): PluginSubscriptionToken
}

export interface PluginLoggerApi {
  debug(message: string, ...args: unknown[]): void
  info(message: string, ...args: unknown[]): void
  warn(message: string, ...args: unknown[]): void
  error(message: string, ...args: unknown[]): void
}

export interface PluginDownload {
  id: string
  name: string
  status: 'pending' | 'downloading' | 'paused' | 'completed' | 'failed' | 'cancelled'
  progress: number
  downloaded: number
  total: number
  filePath?: string
  error?: string
}

export interface PluginConfirmOptions {
  message: string
  title?: string
  confirmText?: string
  cancelText?: string
  type?: 'info' | 'warning' | 'danger'
}

export interface PluginApi {
  contribute: PluginContributeApi
  apps: PluginAppsApi
  launch: PluginLaunchTools
  settings: PluginSettingsApi
  system: PluginSystemApi
  fs: PluginFsApi
  git: PluginGitApi
  python: PluginPythonApi
  http: PluginHttpApi
  gallery: PluginGalleryApi
  extensions: PluginExtensionsApi
  models: {
    list(appId: string): Promise<ModelInfoFromBackend[]>
    openMarket(search: string, appId?: string, categoryId?: string): Promise<void>
  }
  downloads: {
    enqueue(input: {
      url: string
      directory: string
      filename?: string
      appId?: string
    }): Promise<string>
    list(): readonly PluginDownload[]
    observe(onChange: (items: readonly PluginDownload[]) => void): PluginSubscriptionToken
  }
  /** Register timers, watchers and other resources for cleanup on deactivate or failed activation. */
  onDispose(dispose: () => void | Promise<void>): PluginSubscriptionToken
  ui: {
    openDirectory(options?: { title?: string; defaultPath?: string }): Promise<string | null>
    /** Opens a local page ID or a qualified "pluginId:pageId" in the current workspace. */
    openPage(pageId: string): Promise<void>
    /** Opens the workspace's server and hardware management page. */
    openServerManager(): Promise<void>
    openFile(options?: {
      title?: string
      defaultPath?: string
      filters?: { name: string; extensions: string[] }[]
    }): Promise<string | null>
    confirm(options: string | PluginConfirmOptions): Promise<boolean>
    toast: PluginToast
    notifyDesktop(title: string, body: string): void
    downloadTextFile(filename: string, content: string, type?: string): void
    /** Opens an inline recipe or `.kano-recipe.json` bundle document in the App Market preview. */
    previewRecipe(document: unknown, sourceLabel?: string): Promise<void>
  }
  meta: PluginMetaApi
  rpc: PluginRpcApi
  storage: PluginStorageApi
  shell: PluginShellApi
  services: PluginServicesApi
  tasks: PluginTasksApi
  events: PluginEventsApi
  appLifecycle: PluginAppLifecycleApi
  sessions: PluginSessionsApi
  logger: PluginLoggerApi
}

export interface AppPluginApi extends PluginApi {
  readonly app: PluginBoundApp
}

export type ToastKind = 'info' | 'success' | 'warning' | 'error'
export interface PluginToastAction {
  label: string
  onClick: () => void | Promise<void>
}
export interface PluginToastOptions {
  duration?: number
  closable?: boolean
  action?: PluginToastAction
  cancel?: PluginToastAction
  dedupeKey?: string
}
export type PluginToast = Record<
  ToastKind,
  (title: string, message?: string, options?: PluginToastOptions) => string
> & {
  remove(id: string): void
  exception(
    title: string,
    cause: unknown,
    fallbackMessage?: string,
    options?: PluginToastOptions
  ): string
}
