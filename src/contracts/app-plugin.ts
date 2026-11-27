import type {
  PluginCommand,
  PluginUiSlot,
  PluginPage,
  PluginWorkspaceTab,
  PluginAppAction
} from '../api/contributions'
import type { PluginLaunchParticipant } from './launch-pipeline'
import type { InstallRecipe } from './install-recipe'
import type { DropHandlerRegistration } from './drop'
import type { AppPluginApi, PluginApi } from '../api/types'
import type { AppInstance } from './app-context'
import type { ModelMarketProvider } from './model-market'
import type {
  ExtensionMarketProvider,
  ExtensionProvider,
  LaunchProvider,
  ModelProvider,
  PythonCandidate,
  VersionProvider
} from './providers'

export interface PluginIdentifier {
  type: 'file' | 'folder' | 'git-remote' | 'package-json' | 'requirements'
  pattern: string
  weight?: number
}

export interface WebViewConfig {
  urlTemplate: string
  defaultPort: number
  portParamId?: string
  autoOpen?: boolean
  /** Return a URL only when application output explicitly announces a ready WebUI. */
  getReadyUrlFromLog?(content: string, params: Record<string, unknown>): string | null
}

export interface AppImportDiscovery {
  suggestedName?: string
  pythonPath?: string
  nodePath?: string
  binaryPath?: string
  initialParams?: Record<string, unknown>
  initialEnv?: Record<string, string>
}

export interface AppPythonConfig {
  candidates?: PythonCandidate[] | ((appPath: string) => PythonCandidate[])
  minVersion?: string
  maxVersion?: string
}

export interface PluginAppContribution {
  /** A returned cleanup runs when the update completes, fails, or pauses for confirmation. */
  beforeUpdate?(
    api: AppPluginApi,
    app: AppInstance,
    automaticSnapshot: boolean
  ): Promise<void | (() => void)>
  icon?: string
  color?: string
  identifiers?: PluginIdentifier[]
  webview?: WebViewConfig
  tabs?: PluginWorkspaceTab[]
  actions?: PluginAppAction[]
  python?: AppPythonConfig
  discoverImport?(path: string, api: PluginApi): Promise<AppImportDiscovery | null>
  onInstalled?(context: {
    app: AppInstance
    mode: 'install' | 'apply' | 'import'
    api: AppPluginApi
  }): void | Promise<void>
  /** A positive probe adds one match point, including when no declarative identifier matches. */
  detect?(path: string, api: PluginApi): Promise<boolean>
  launchProvider?: LaunchProvider
  modelProvider?: ModelProvider
  versionProvider?: VersionProvider
  extensionProvider?: ExtensionProvider
  extensionMarketProvider?: ExtensionMarketProvider
}

export interface DefinedPlugin {
  /** Global catalogs; independent of an app contribution. */
  modelMarkets?: ModelMarketProvider[]
  recipes?: InstallRecipe[]
  commands?: PluginCommand[]
  pages?: PluginPage[]
  slots?: PluginUiSlot[]
  launchParticipants?: PluginLaunchParticipant[]
  drops?: DropHandlerRegistration[]
  app?: PluginAppContribution
  activate?(api: PluginApi): void | Promise<void>
  deactivate?(): void | Promise<void>
}
