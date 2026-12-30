import type { Component } from 'vue'
import type { AppInstance, AppStatus, PublicAppInstance } from '../contracts/app-context'
import type { DropHandlerRegistration } from '../contracts/drop'
import type { InstallRecipe } from '../contracts/install-recipe'
import type { PluginLaunchParticipant } from '../contracts/launch-pipeline'
import type { LaunchSessionState } from '../contracts/session'
import type { AppPluginApi, PluginApi, PluginSubscriptionToken } from './types'

export interface ServiceToken<T extends object> {
  readonly id: string
  readonly __type?: T
}

export function defineService<T extends object>(id: string): ServiceToken<T> {
  return Object.freeze({ id })
}

export interface PluginWorkspaceTab {
  id: string
  label: string
  icon: string
  order?: number
  component: Component
  keepAlive?: boolean
  /** Defaults to workspaces owned by the contributing plugin. */
  filter?: { pluginIds?: string[]; appIds?: string[] }
  visibleWhen?(app: AppInstance | PublicAppInstance): boolean
}

/** A configured OpenAI-compatible endpoint on the active execution server. */
export interface InferenceEndpoint {
  id: string
  name: string
  status: AppStatus
  baseURL: string
  requiresApiKey: boolean
}

/** The public contract of the 'kano:llm-endpoints' service. */
export interface InferenceEndpointsService {
  /** Stable owning plugin ID. Endpoint IDs are local to this provider. */
  readonly providerId: string
  list(): readonly InferenceEndpoint[]
  getApiKey?(endpointId: string): string | undefined | Promise<string | undefined>
}

export const LlmEndpoints = defineService<InferenceEndpointsService>('kano:llm-endpoints')

/** Model directories explicitly offered to other plugins on this execution server. */
export interface SharedModelDirectoriesService {
  list(): readonly { appId: string; name: string; path: string; layout: 'sd-webui' | 'comfyui' }[]
}

export const SharedModelDirectories = defineService<SharedModelDirectoriesService>(
  'kano:shared-model-directories'
)

export interface PluginServicesApi {
  /** Calls onChange immediately, then whenever the providers for this service token change. */
  watch<T extends object>(
    service: ServiceToken<T>,
    onChange: (services: readonly T[]) => void
  ): PluginSubscriptionToken
  provide<T extends object>(service: ServiceToken<T>, implementation: T): PluginSubscriptionToken
  consume<T extends object>(service: ServiceToken<T>): T | undefined
  list<T extends object>(service: ServiceToken<T>): readonly T[]
}

export interface PluginTaskHandle {
  update(patch: { detail?: string; progress?: number; subtitle?: string }): void
}

export interface PluginTasksApi {
  run<T>(
    options: { title: string; subtitle?: string; icon?: string; cancellable?: boolean },
    executor: (task: PluginTaskHandle, signal: AbortSignal) => Promise<T>
  ): Promise<T>
}

export interface PluginCommand {
  id: string
  label: string
  icon: string
  keywords?: string[]
  shortcut?: string
  run(api: PluginApi): void | Promise<void>
}

export interface PluginPage {
  id: string
  label: string
  icon: string
  entry: 'sidebar' | 'tools'
  component: Component
}

export type AppActionPlacement = 'context-menu' | 'quick-action' | 'header'

export type PluginAppAction = {
  id: string
  label: string
  icon: string
  description?: string
  order?: number
  /** Defaults to the overview's quick actions. */
  placements?: readonly AppActionPlacement[]
  /** Defaults to applications owned by the contributor. */
  filter?(app: AppInstance | PublicAppInstance): boolean
} & (
  | { kind: 'tab' | 'folder' | 'url'; target: string; run?: never }
  | {
      kind?: never
      target?: never
      run(app: AppInstance | PublicAppInstance, api: AppPluginApi): void | Promise<void>
    }
)

export type PluginUiSlotId =
  | 'titlebar:status'
  | 'home:sections'
  | 'app:models:settings'
  | 'app:maintenance'
  | 'app:python:toolbar'
  | 'app:overview:header-actions'
  | 'app:overview:sections'
  | 'workbench:panel'
  | 'workspace:overlays'

export interface PluginUiSlot {
  id: string
  slot: PluginUiSlotId
  label?: string
  icon?: string
  order?: number
  component: Component
  visibleWhen?(context: { app?: AppInstance | PublicAppInstance }): boolean
}

export interface PluginSettingsApi {
  get<T = unknown>(key: string): Promise<T>
  getAll(): Promise<Record<string, unknown>>
  set(key: string, value: unknown): Promise<void>
  onChange(handler: (settings: Record<string, unknown>) => void): PluginSubscriptionToken
}

export interface PluginContributeApi {
  tab(tab: PluginWorkspaceTab): PluginSubscriptionToken
  page(page: PluginPage): PluginSubscriptionToken
  slot(slot: PluginUiSlot): PluginSubscriptionToken
  command(command: PluginCommand): PluginSubscriptionToken
  action(action: PluginAppAction): PluginSubscriptionToken
  launchParticipant(participant: PluginLaunchParticipant): PluginSubscriptionToken
  drop(handler: DropHandlerRegistration): PluginSubscriptionToken
  recipe(recipe: InstallRecipe): PluginSubscriptionToken
}

export interface PluginWebviewScriptOptions {
  /** Switch to the application's WebUI tab and ensure the guest page is loaded before evaluation (default: true). */
  openTab?: boolean
  /** Evaluate the script as if triggered by a user gesture inside Chromium (default: false). */
  userGesture?: boolean
  /** Maximum time in milliseconds to wait for the WebUI guest to become ready and finish evaluation (default: 20_000). */
  timeoutMs?: number
}

export interface PluginAppsApi {
  start(appId: string): Promise<void>
  stop(appId: string): Promise<void>
  restart(appId: string): Promise<void>
  openTab(appId: string, target: string): Promise<void>
  executeWebviewScript<T = unknown>(
    appId: string,
    script: string,
    options?: PluginWebviewScriptOptions
  ): Promise<T>
  list(): readonly AppInstance[]
  list(pluginId: string): readonly PublicAppInstance[]
  getParams(appId: string): Record<string, unknown>
  setParam(appId: string, key: string, value: unknown): Promise<void>
  getRuntime(appId: string): LaunchSessionState
}

export interface PluginBoundApp {
  readonly id: string
  readonly pluginId: string
  getInstance(): AppInstance | PublicAppInstance | undefined
  switchTab(tabId: string): void
  executeWebviewScript<T = unknown>(
    script: string,
    options?: PluginWebviewScriptOptions
  ): Promise<T>
  getParams(): Record<string, unknown>
  setParam(key: string, value: unknown): Promise<void>
  getRuntime(): LaunchSessionState
  start(): Promise<void>
  stop(): Promise<void>
  restart(): Promise<void>
}
