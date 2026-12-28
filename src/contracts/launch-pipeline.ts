import type { LaunchProvider } from './providers'
import type { PluginApi } from '../api/types'
import type { GitInfo, LaunchCheckAction, LaunchResult, PreCheckResult } from './launch'

export type LaunchBackendKind = 'cuda' | 'hip' | 'zluda' | 'directml' | 'level-zero' | 'mps' | 'cpu'

export type LaunchFactsCollectionStatus = 'skipped' | 'collected' | 'failed'

export type LaunchGpuVendor = 'nvidia' | 'amd' | 'intel' | 'apple' | 'cpu' | 'unknown'

export interface LaunchHostGpuFacts {
  id: string
  ordinal: number
  vendor: LaunchGpuVendor
  name: string
  memoryTotal: number
  memoryFree?: number
  driverVersion?: string
  pciBusId?: string
  computeCapability?: string
  memoryPoolsSupported?: boolean
  usingTcc?: boolean
  backendCandidates: Exclude<LaunchBackendKind, 'cpu'>[]
}

export interface LaunchHostBackendFacts {
  kind: Exclude<LaunchBackendKind, 'cpu'>
  available: boolean
  version?: string
  driverVersion?: string
  driverSupportedVersion?: string
  toolkitVersion?: string
  toolkitPath?: string
  runtimePath?: string
  path?: string
}

export interface LaunchHostFacts {
  status: LaunchFactsCollectionStatus
  generation?: number
  os: {
    name: string
    platform: string
    version: string
    architecture: string
  }
  platform: {
    hostname?: string
    uptime?: number
    homeDir?: string
    dataDir?: string
  }
  cpu: {
    model: string
    cores: number
    threads: number
    frequency?: number
  }
  memory: {
    total: number
    available: number
    used?: number
    usedPct?: number
  }
  pageFile?: {
    total?: number
    available?: number
  }
  gpus: LaunchHostGpuFacts[]
  backends: Partial<Record<Exclude<LaunchBackendKind, 'cpu'>, LaunchHostBackendFacts>>
  hostCandidates?: LaunchResolvedBackendCandidate[]
  defaultSelection?: LaunchSelection
}

export interface LaunchPythonPackageFacts {
  name: string
  version?: string
  location?: string
}

export interface LaunchTorchFacts {
  version?: string
  cudaVersion?: string
  hipVersion?: string
  xpuVersion?: string
  supportsDirectML?: boolean
  supportsIpex?: boolean
}

export interface LaunchOnnxRuntimeFacts {
  version?: string
  useCuda?: boolean
  cudaVersion?: string
}

export interface LaunchPythonRuntimeInfo {
  path?: string
  version?: string
  architecture?: string
  isVirtualEnv?: boolean
}

export interface LaunchRuntimeFacts {
  status: LaunchFactsCollectionStatus
  node?: { path: string; version: string; environment: Record<string, string> }
  python?: LaunchPythonRuntimeInfo
  packages?: LaunchPythonPackageFacts[]
  torch?: LaunchTorchFacts
  onnxruntime?: LaunchOnnxRuntimeFacts
  metadata?: Record<string, unknown>
}

export interface LaunchFactsRequirements {
  repo?: boolean
  pythonRuntime?: boolean
  backendSelection?: boolean
}

export interface LaunchSelection {
  backend?: LaunchBackendKind
  gpuId?: string
  gpuOrdinal?: number
}

export interface LaunchCapabilityFeatureSet {
  bf16?: boolean
  fp16?: boolean
  fp8?: boolean
  cudnn8?: boolean
  memoryPools?: boolean
  tensorCores?: boolean
}

export interface LaunchResolvedBackendCandidate {
  id: string
  backend: LaunchBackendKind
  vendor: LaunchGpuVendor
  name: string
  vramMB: number
  selectable: boolean
  gpuId?: string
  gpuOrdinal?: number
  reasons: string[]
  features: LaunchCapabilityFeatureSet
}

export interface LaunchCapabilityResolution {
  candidates: LaunchResolvedBackendCandidate[]
  defaultSelection: LaunchSelection
}

export interface LaunchExecutionContext {
  readonly command: string
  readonly args: readonly string[]
  readonly pythonPath?: string
  readonly cwd: string
  readonly env: Readonly<Record<string, string>>
  readonly inheritEnv: boolean
}

export interface LaunchFacts {
  app: {
    id: string
    name: string
    path: string
    pluginId: string
    configuredPythonPath?: string
    configuredNodePath?: string
    configuredEnv?: Record<string, string>
  }
  repo?: GitInfo
  params: Record<string, unknown>
  host: LaunchHostFacts
  runtime: LaunchRuntimeFacts
  capabilities?: LaunchCapabilityResolution
  selection?: LaunchSelection
  /** Compiled once before preflight; probes and process start use this same environment. */
  readonly execution?: LaunchExecutionContext
}

export interface LaunchCheckResult extends PreCheckResult {
  id: string
  stage: 'host' | 'runtime' | 'selection' | 'compile'
}

export interface LaunchCompilationResult extends LaunchResult {
  checks?: LaunchCheckResult[]
}

export interface LaunchStrategy {
  requirements?: LaunchFactsRequirements
  resolveSelection?(facts: LaunchFacts, api: PluginApi): Promise<LaunchSelection | undefined>
  preflight?(facts: LaunchFacts, api: PluginApi): Promise<LaunchCheckResult[]>
  executeCheckAction?(
    facts: LaunchFacts,
    check: LaunchCheckResult,
    action: LaunchCheckAction,
    api: PluginApi
  ): Promise<void>
  compile?(facts: LaunchFacts, api: PluginApi): Promise<LaunchCompilationResult>
}

export interface PythonDependencyRequest {
  files: Array<{ path: string; optional?: boolean }>
  directories?: Array<{
    path: string
    requirements?: string
    exclude?: string[]
    disabled_suffix?: string
  }>
  packages?: string[]
  constraints?: string[]
  overrides?: string[]
  gpu_vendors?: string[]
  index?: string
  execution: {
    working_dir: string
    environment: Readonly<Record<string, string>>
    inherit_env: boolean
  }
}

export interface PythonDependencyConflictDemand {
  source: string
  requirement: string
}

export interface PythonDependencyConflict {
  package: string
  installed?: string
  demands: PythonDependencyConflictDemand[]
}

export interface PythonDependencyAdvisory {
  code: string
  severity: 'warning' | 'info' | 'error'
  title: string
  detail: string
  packages?: string[]
}

export interface PythonDependencyReport {
  satisfied: boolean
  sources: Array<{ path: string; label: string }>
  issues: Array<{
    requirement: string
    source: string
    kind: 'missing' | 'version' | 'python' | 'unverified'
    installed?: string
  }>
  conflicts?: PythonDependencyConflict[]
  advisories?: PythonDependencyAdvisory[]
}

export interface ProcessLogEvent {
  process_id: string
  name: string
  type: 'stdout' | 'stderr' | 'system'
  content: string
  timestamp: string
}

export interface LaunchPlanInput {
  id: string
  name: string
  path: string
  pluginId: string
  pythonPath?: string
  nodePath?: string
  params: Record<string, unknown>
  env?: Record<string, string>
  backendSelection?: LaunchSelection
  dependencyConstraints?: string[]
  dependencyOverrides?: string[]
  skipLaunchDependencyPrep?: boolean
  pythonPackageIndex?: string
}
export interface AppLaunchPlan {
  facts: LaunchFacts
  checks: LaunchCheckResult[]
  dependencies?: { request: PythonDependencyRequest; report: PythonDependencyReport }
}
export interface LaunchRunContext extends AppLaunchPlan {
  readonly runId: string
  readonly appId: string
  readonly mode: 'plan-only' | 'start'
  readonly signal: AbortSignal
  readonly input: LaunchPlanInput
  readonly provider: LaunchProvider
  readonly api: PluginApi
  addCheck(check: LaunchCheckResult): void
  log(source: string, message: string): void
}
export interface LaunchParticipant {
  readonly id: string
  readonly order?: number
  appliesTo?(ctx: Pick<LaunchRunContext, 'input' | 'provider'>): boolean
  collectFacts?(ctx: LaunchRunContext): Promise<void>
  afterCompile?(ctx: LaunchRunContext, draft: LaunchCompilationResult): Promise<void>
  /** Start-only, once per run. A recompile refreshes facts, the command and dependency diagnostics. */
  prepareEnvironment?(ctx: LaunchRunContext): Promise<{ recompile?: boolean } | void>
  preflight?(ctx: LaunchRunContext): Promise<LaunchCheckResult[] | void>
  beforeSpawn?(ctx: LaunchRunContext, execution: LaunchExecutionContext): Promise<void>
  onProcessLog?(ctx: LaunchRunContext, event: ProcessLogEvent): void
  awaitReadiness?(ctx: LaunchRunContext): Promise<{ webUrl?: string } | void>
}
export interface PluginLaunchParticipant extends LaunchParticipant {
  filter?: { pluginIds?: string[]; appIds?: string[] }
}
