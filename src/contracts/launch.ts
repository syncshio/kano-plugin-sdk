import type {
  LaunchBackendKind,
  LaunchCapabilityResolution,
  LaunchFacts,
  LaunchHostFacts,
  LaunchResolvedBackendCandidate,
  LaunchRuntimeFacts
} from './launch-pipeline'
import type { ParamAvailability } from './params'

export const LAUNCH_CHECK_ACTION_IDS = {
  RefreshHostCapabilities: 'refresh-host-capabilities',
  OpenPythonSettings: 'open-python-settings',
  OpenLaunchSettings: 'open-launch-settings',
  OpenVersionManagement: 'open-version-management',
  OpenExtensionManagement: 'open-extension-management',
  ApplyLaunchParam: 'apply-launch-param',
  ApplyBackendSelection: 'apply-backend-selection',
  OpenUrl: 'open-url'
} as const

export type StandardLaunchCheckActionId =
  (typeof LAUNCH_CHECK_ACTION_IDS)[keyof typeof LAUNCH_CHECK_ACTION_IDS]

export type LaunchEntry =
  | { type: 'python'; script: string; prelude?: (ctx: LaunchRuleContext) => string[] }
  | { type: 'node'; script: string; executable?: { param: string } }
  | { type: 'binary'; path: string | { param: string } }
  | { type: 'shell'; command: string }

export type FeatureDetector =
  | { fileExists: string }
  | { fileContains: { path: string; pattern: string } }
  | { envSet: string }
  | { custom: (ctx: LaunchRuleContext, api: import('../api/types').PluginApi) => Promise<boolean> }

export interface GitInfo {
  commit: string
  commitShort: string
  branch: string
  tags: string[]
  remoteUrl: string
  forkId?: string
  commitOrder?: Map<string, number>
}

export interface LaunchRuleContext {
  app: LaunchFacts['app']
  params: LaunchFacts['params']
  host: LaunchHostFacts
  os: 'windows' | 'linux' | 'macos'
  repo?: GitInfo
  runtime: LaunchRuntimeFacts
  capabilities?: LaunchCapabilityResolution
  selection?: LaunchResolvedBackendCandidate
  hasFeature: (detector: FeatureDetector) => Promise<boolean>
  compareVersion: (tag: string) => number
  isCommitAfter: (commitHash: string) => boolean
  isCommitBefore: (commitHash: string) => boolean
  getParam: <T>(id: string, defaultValue?: T) => T
  getParamDefault: <T>(id: string) => T
  resolvePath: (relativePath: string) => string
  get useCPU(): boolean
  get supportsHalfPrecision(): boolean
  get vramMB(): number
}

export interface LaunchPreset {
  id: string
  name?: string
  label?: string
  description?: string
  icon?: string
  params: Record<string, unknown>
  isDefault?: boolean
  available?: ParamAvailability
  showWhen?: ParamAvailability
}

export type PreCheckSeverity = 'error' | 'warning' | 'info'

interface LaunchCheckActionBase<TId extends string> {
  id: TId
  label: string
  description?: string
  confirm?: boolean
  confirmMessage?: string
  destructive?: boolean
}

export type RefreshHostCapabilitiesLaunchCheckAction = LaunchCheckActionBase<
  typeof LAUNCH_CHECK_ACTION_IDS.RefreshHostCapabilities
>

export type OpenPythonSettingsLaunchCheckAction = LaunchCheckActionBase<
  typeof LAUNCH_CHECK_ACTION_IDS.OpenPythonSettings
>

export type OpenLaunchSettingsLaunchCheckAction = LaunchCheckActionBase<
  typeof LAUNCH_CHECK_ACTION_IDS.OpenLaunchSettings
>

export type OpenVersionManagementLaunchCheckAction = LaunchCheckActionBase<
  typeof LAUNCH_CHECK_ACTION_IDS.OpenVersionManagement
>

export type OpenExtensionManagementLaunchCheckAction = LaunchCheckActionBase<
  typeof LAUNCH_CHECK_ACTION_IDS.OpenExtensionManagement
>

export interface ApplyLaunchParamLaunchCheckAction extends LaunchCheckActionBase<
  typeof LAUNCH_CHECK_ACTION_IDS.ApplyLaunchParam
> {
  payload: {
    paramId: string
    value: unknown
  }
}

export interface ApplyBackendSelectionLaunchCheckAction extends LaunchCheckActionBase<
  typeof LAUNCH_CHECK_ACTION_IDS.ApplyBackendSelection
> {
  payload: {
    backend: LaunchBackendKind
    gpuId?: string
    gpuOrdinal?: number
  }
}

export interface OpenUrlLaunchCheckAction extends LaunchCheckActionBase<
  typeof LAUNCH_CHECK_ACTION_IDS.OpenUrl
> {
  payload: {
    url: string
  }
}

export type StandardLaunchCheckAction =
  | RefreshHostCapabilitiesLaunchCheckAction
  | OpenPythonSettingsLaunchCheckAction
  | OpenLaunchSettingsLaunchCheckAction
  | OpenVersionManagementLaunchCheckAction
  | OpenExtensionManagementLaunchCheckAction
  | ApplyLaunchParamLaunchCheckAction
  | ApplyBackendSelectionLaunchCheckAction
  | OpenUrlLaunchCheckAction

export interface CustomLaunchCheckAction extends LaunchCheckActionBase<string> {
  payload?: Record<string, unknown>
}

export type LaunchCheckAction = StandardLaunchCheckAction | CustomLaunchCheckAction

export interface PreCheckResult {
  passed: boolean
  severity: PreCheckSeverity
  message: string
  suggestion?: string
  actions?: LaunchCheckAction[]
  autoFix?: () => Promise<void>
}

export interface LaunchResult {
  command: string
  args: string[]
  env: Record<string, string>
  cwd: string
  warnings?: string[]
}
