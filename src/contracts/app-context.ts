import type { BinaryInstalledVersion, NpmInstalledVersion } from './providers'

export interface AppContext {
  id: string
  name: string
  path: string
  params: Record<string, unknown>
  env?: Record<string, string>
  pythonPath?: string
}

export type AppStatus = 'stopped' | 'starting' | 'running' | 'stopping' | 'error'

/** Public metadata available to other plugins on the active execution server. */
export interface PublicAppInstance {
  id: string
  name: string
  pluginId: string
  status: AppStatus
  webUrl?: string
  icon?: string
  color?: string
}

export interface AppInstance extends AppContext {
  pythonPackageIndex?: string
  nodePath?: string
  npmVersion?: NpmInstalledVersion
  binaryVersions?: BinaryInstalledVersion[]
  pluginId: string
  status: AppStatus
  /** True when the app is detected running outside Kano's process manager. */
  external?: boolean
  processId?: string
  /** Backend process execution ID; processId is the displayed OS PID. */
  executionId?: string
  webUrl?: string
}
