import { defineService } from '../api/contributions'
import type { PluginApi, PluginSubscriptionToken } from '../api/types'

export interface RecipeStudioModelDirOption {
  label: string
  value: string
}

export interface RecipeStudioAppTarget {
  appId: string
  appName: string
  pluginId: string
  appPath: string
  baseDirectory?: string
  pythonPath?: string
  /** Relative subdirectory containing Git extensions/custom nodes (e.g. "custom_nodes", "extensions"). */
  extensionDirectory?: string
  /** Display noun for extensions in UI (e.g. "自定义节点", "扩展插件"). */
  extensionLabel?: string
  /** Fallback upstream Git remote URL if local .git remote is missing. */
  defaultRemoteUrl?: string
  defaultTags?: string[]
  icon?: string
  color?: string
  modelDirectories?: readonly RecipeStudioModelDirOption[]
  /** Pre-sanitized launch parameters safe to include in shared bundles. */
  exportParams?: Record<string, unknown>
}

export interface RecipeStudioAppProvider {
  readonly pluginId: string
  listApps(): RecipeStudioAppTarget[]
}

export interface RecipeStudioOpenRequest {
  appId?: string
}

export interface RecipeStudioService {
  /** Opens the Recipe Studio dialog, optionally pre-selecting an application instance. */
  open(request?: RecipeStudioOpenRequest): Promise<boolean>
  /** Returns whether the given app instance has a registered bundle export target. */
  hasAppTarget(appId: string): boolean
  /** Registers an application plugin's exportable instances and metadata hints. */
  registerAppProvider(provider: RecipeStudioAppProvider): PluginSubscriptionToken
}

export const RecipeStudio = defineService<RecipeStudioService>('kano:recipe-studio')

/** Connects an application plugin (e.g. ComfyUI, SD WebUI) to the standalone Recipe Studio service. */
export function connectRecipeStudio(
  api: PluginApi,
  provider: RecipeStudioAppProvider
): PluginSubscriptionToken {
  let bound: PluginSubscriptionToken | undefined
  const watchToken = api.services.watch(RecipeStudio, ([service]) => {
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
