import type { ParamDefinition } from '../contracts/params'

export type PluginManifestVersion = 1

export interface PluginRuntimeManifest {
  entry: string
  style?: string
}

export type PluginFsPermission = 'read' | 'write'

export interface PluginPermissionsManifest {
  /** Exact HTTPS origins allowed for model market HTTP requests. */
  network?: string[]
  /** Execution-server filesystem capabilities. */
  fs?: PluginFsPermission[]
  /** Execution-server HTTP, streaming, and WebSocket requests. */
  http?: boolean
  /** Execution-server Git repository queries and mutations. */
  git?: boolean
  /** Execution-server Python environment queries and package sync. */
  python?: boolean
  shell?: Array<'openExternal' | 'openFolder' | 'showItemInFolder'>
  storage?: boolean
  systemMetrics?: boolean
  launchPipeline?: boolean
  /** Execution-server media index and batch gallery operations. */
  gallery?: boolean
}

export interface PluginEnginesManifest {
  kano?: string
  pluginSdk?: string
}

export interface PluginManifest {
  $schema?: string
  manifestVersion: PluginManifestVersion
  id: string
  name: string
  version: string
  description?: string
  author?: string
  homepage?: string
  keywords?: string[]
  runtime: PluginRuntimeManifest
  settings?: ParamDefinition[]
  permissions?: PluginPermissionsManifest
  engines?: PluginEnginesManifest
}
