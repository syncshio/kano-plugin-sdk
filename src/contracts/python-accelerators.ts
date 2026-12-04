import { defineService } from '../api/contributions'
import type { PluginApi, PluginSubscriptionToken } from '../api/types'

export type AcceleratorId =
  | 'triton'
  | 'sageattention'
  | 'onnxruntime-gpu'
  | 'insightface'
  | 'xformers'
  | 'flash-attn'
  | 'nunchaku'

export interface AcceleratorLaunchIntegration {
  id: AcceleratorId
  /** Concise secondary action label (e.g. "在启动配置中启用") */
  label: string
  /** Returns whether this accelerator is already enabled in the app's launch params */
  isEnabled(): boolean
  /** Applies the app-specific launch parameter change */
  enable(): Promise<void>
}

export interface AcceleratorAppContext {
  appId: string
  appName: string
  appPath: string
  pythonPath: string
  packageIndexUrl?: string
  integrations?: readonly AcceleratorLaunchIntegration[]
}

export interface AcceleratorAppProvider {
  readonly pluginId: string
  resolveApp(appId: string): AcceleratorAppContext | undefined
}

export interface AcceleratorOpenRequest {
  appId?: string
  appName?: string
  appPath?: string
  pythonPath?: string
  packageIndexUrl?: string
  focusId?: AcceleratorId | string
  onInstalled?: () => void | Promise<void>
}

export interface PythonAcceleratorsService {
  /** Maps a missing Python module or pip package name to a managed AcceleratorId, or null if unmanaged */
  resolvePackage(packageOrModuleName?: string | null): AcceleratorId | null
  /** Opens the Python Accelerators drawer in-place without forcing tab navigation */
  open(request: AcceleratorOpenRequest): Promise<boolean>
  /** Registers an application plugin's Python resolver and optional launch parameter bindings */
  registerAppProvider(provider: AcceleratorAppProvider): PluginSubscriptionToken
}

export const PythonAccelerators = defineService<PythonAcceleratorsService>(
  'kano:python-accelerators'
)

/** Connects an application plugin (e.g. ComfyUI, SD WebUI) to the shared Python Accelerators service. */
export function connectPythonAccelerators(
  api: PluginApi,
  provider: AcceleratorAppProvider
): PluginSubscriptionToken {
  let bound: PluginSubscriptionToken | undefined
  const watchToken = api.services.watch(PythonAccelerators, ([service]) => {
    bound?.dispose()
    bound = service?.registerAppProvider(provider)
  })
  return {
    id: watchToken.id,
    dispose() {
      bound?.dispose()
      bound = undefined
      watchToken.dispose()
    }
  }
}
