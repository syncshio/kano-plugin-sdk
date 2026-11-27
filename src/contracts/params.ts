import type {
  LaunchBackendKind,
  LaunchCapabilityFeatureSet,
  LaunchGpuVendor
} from './launch-pipeline'
import type { FeatureDetector, LaunchRuleContext } from './launch'

export interface VersionConstraint {
  minCommit?: string
  maxCommit?: string
  minTag?: string
  maxTag?: string
  branches?: string[]
}

export type ParamAvailability =
  | { feature: FeatureDetector }
  | { forks: string[] }
  | { version: VersionConstraint }
  | { minVersion: string }
  | { maxVersion: string }
  | { minCommit: string }
  | { maxCommit: string }
  | { os: ('windows' | 'linux' | 'macos')[] }
  | { gpuVendor: LaunchGpuVendor[] }
  | { backend: LaunchBackendKind[] }
  | { minMemoryMB: number }
  | { backendFeature: keyof LaunchCapabilityFeatureSet }
  | { and: ParamAvailability[] }
  | { or: ParamAvailability[] }
  | { not: ParamAvailability }
  | ((ctx: LaunchRuleContext) => boolean | Promise<boolean>)

export type ParamType = 'boolean' | 'string' | 'number' | 'select' | 'path' | 'text' | 'port'

export interface ParamOption {
  label: string
  value: string | number | boolean
  description?: string
  available?: ParamAvailability
  audience?: ParamAudience
  cli?: string | CliArgument | CliArgument[]
}

export type ParamCondition =
  | { param: string; equals: unknown }
  | { param: string; notEquals: unknown }
  | { param: string; in: unknown[] }
  | { param: string; truthy: boolean }
  | { param: string; set: boolean }
  | { and: ParamCondition[] }
  | { or: ParamCondition[] }
  | { not: ParamCondition }

export type ParamEmitWhen = 'always' | 'truthy' | 'changed' | 'set'

export type CliValue =
  | { param: string; optional?: boolean }
  | { literal: string | number | boolean }

export interface CliArgument {
  arg: string
  format?: 'flag' | 'value' | 'equals' | 'values' | 'repeat'
  when?: ParamEmitWhen
  /** Values are separate argv entries; omitted uses this parameter's value. */
  values?: CliValue[]
  split?: 'lines' | 'whitespace' | 'comma'
  join?: string
  resolvePath?: boolean
  falseArg?: string
}

export type CliMapping =
  | string
  | CliArgument
  | CliArgument[]
  | ((value: unknown, ctx: LaunchRuleContext) => string[])

export interface ParamRule {
  id: string
  /** A true condition reports this issue. */
  when: ParamCondition
  message: string
  severity?: 'error' | 'warning'
  params: string[]
}

export type EnvMapping =
  | string
  | {
      name: string
      format?: 'value' | 'boolean' | 'path'
      when?: ParamEmitWhen
      transform?: (value: unknown, ctx: LaunchRuleContext) => string
    }
  | ((value: unknown, ctx: LaunchRuleContext) => Record<string, string>)

export interface ParamGroup {
  id: string
  label: string
  icon?: string
  description?: string
  order?: number
  collapsed?: boolean
}

export type ParamAudience = 'basic' | 'advanced' | 'expert'

export interface ParamDefinition {
  id: string
  label: string
  description?: string
  type: ParamType
  /** Path inputs default to directories. File filters use extensions without a dot. */
  pathKind?: 'file' | 'directory'
  fileFilters?: { name: string; extensions: string[] }[]
  options?: ParamOption[]
  min?: number
  max?: number
  step?: number
  /** Enforce whole numbers; step only controls the input increment. */
  integer?: boolean
  /** Allow an empty numeric, select or boolean value instead of requiring a value. */
  optional?: boolean
  placeholder?: string
  default?: unknown
  defaultFn?: (ctx: LaunchRuleContext) => unknown
  group?: string
  order?: number
  audience?: ParamAudience
  showWhen?: ParamCondition
  available?: ParamAvailability
  cli?: CliMapping
  /** Extra owned flags for a custom CLI callback. Declarative outputs are inferred. */
  ownedArgs?: string[]
  env?: EnvMapping
  required?: boolean
  validate?: (value: unknown, ctx: LaunchRuleContext) => string | null
  docsUrl?: string
  warning?: string
  deprecated?: string
}
