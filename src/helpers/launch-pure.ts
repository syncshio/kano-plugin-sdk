import type { LaunchHelpers, PythonProbeResult } from '../api/launch-tools'
import type {
  LaunchBackendKind,
  LaunchCapabilityResolution,
  LaunchCheckResult,
  LaunchFacts,
  LaunchResolvedBackendCandidate,
  LaunchRuntimeFacts,
  LaunchSelection
} from '../contracts/launch-pipeline'

const PRIORITY: LaunchBackendKind[] = [
  'cuda',
  'mps',
  'hip',
  'level-zero',
  'zluda',
  'directml',
  'cpu'
]
const MIN_ACCELERATOR_VRAM_MB = 3072
const MIN_DIRECTML_PREFERRED_VRAM_MB = 4096

const PROBE_SIGNAL_KEYS = new Set([
  'torch',
  'onnxruntime',
  'cuda_available',
  'mps_available',
  'xpu_available',
  'cuda_version',
  'hip_version',
  'xpu_version',
  'supports_directml',
  'supports_ipex',
  'use_cuda',
  'providers',
  'xformers',
  'flash_attn',
  'sdp_available'
])

export function isWindowsPlatform(platform?: string): boolean {
  const target = platform ?? (typeof navigator === 'undefined' ? '' : (navigator.platform ?? ''))
  return /^(win32|win64|windows|wince)$/i.test(target)
}

function normalizePathSeparators(path: string): string {
  const normalized = path.replace(/[\\/]+/g, '/')
  return /^[\\/]{2}[^\\/]/.test(path) ? '/' + normalized : normalized
}

function isAbsolutePath(path: string): boolean {
  return /^[a-z]:[\\/]/i.test(path) || path.startsWith('\\\\') || path.startsWith('/')
}

function joinPath(base: string, ...parts: string[]): string {
  const sep = base.includes('\\') ? '\\' : '/'
  const trimmedBase = base.replace(/[\\/]+$/, '')
  const trimmedParts = parts
    .filter((part) => part.length > 0)
    .map((part) => part.replace(/^[\\/]+/, '').replace(/[\\/]+$/, ''))
  if (trimmedParts.length === 0) return base
  return normalizePathSeparators([trimmedBase, ...trimmedParts].join(sep)).replaceAll('/', sep)
}

export function resolvePath(basePath: string, candidatePath: string): string {
  return isAbsolutePath(candidatePath) ? candidatePath : joinPath(basePath, candidatePath)
}

function findCandidate(
  candidates: LaunchResolvedBackendCandidate[],
  selection?: LaunchSelection
): LaunchResolvedBackendCandidate | undefined {
  if (!selection?.backend) return undefined
  return candidates.find((candidate) => {
    if (candidate.backend !== selection.backend) return false
    if (selection.backend === 'cpu') return true
    if (selection.gpuId && candidate.gpuId !== selection.gpuId) return false
    return selection.gpuOrdinal === undefined || candidate.gpuOrdinal === selection.gpuOrdinal
  })
}

function selectionOf(candidate: LaunchResolvedBackendCandidate): LaunchSelection {
  return { backend: candidate.backend, gpuId: candidate.gpuId, gpuOrdinal: candidate.gpuOrdinal }
}

function normalizeLaunchSelection(
  selection: LaunchSelection | undefined,
  capabilities: LaunchCapabilityResolution
): LaunchSelection {
  if (selection?.backend === 'cpu') return { backend: 'cpu' }
  const candidate = findCandidate(capabilities.candidates, selection)
  return candidate ? selectionOf(candidate) : capabilities.defaultSelection
}

export function selectLaunchCapability(
  facts: Pick<LaunchFacts, 'capabilities' | 'selection'>,
  selection = facts.selection
): LaunchResolvedBackendCandidate | undefined {
  if (!facts.capabilities) return undefined
  const normalized = normalizeLaunchSelection(selection, facts.capabilities)
  return findCandidate(facts.capabilities.candidates, normalized)
}

export function resolveDefaultCapabilityCandidates(
  candidatesInput: readonly LaunchResolvedBackendCandidate[],
  hostSelection?: LaunchSelection
): LaunchCapabilityResolution {
  const candidates = [...candidatesInput]
  if (!candidates.some((candidate) => candidate.backend === 'cpu')) {
    candidates.push({
      id: 'cpu',
      backend: 'cpu',
      vendor: 'cpu',
      name: 'CPU',
      vramMB: 0,
      selectable: true,
      reasons: [],
      features: {
        fp16: false,
        bf16: false,
        fp8: false,
        cudnn8: false,
        memoryPools: false,
        tensorCores: false
      }
    })
  }
  candidates.sort(
    (left, right) =>
      PRIORITY.indexOf(left.backend) - PRIORITY.indexOf(right.backend) ||
      right.vramMB - left.vramMB ||
      (left.gpuOrdinal ?? Number.MAX_SAFE_INTEGER) - (right.gpuOrdinal ?? Number.MAX_SAFE_INTEGER)
  )
  const hostDefault = findCandidate(candidates, hostSelection)
  const accelerators = candidates.filter((c) => c.selectable && c.backend !== 'cpu')
  const accelerator =
    accelerators.find(
      (c) => c.backend !== 'directml' || c.vramMB > MIN_DIRECTML_PREFERRED_VRAM_MB
    ) ?? accelerators[0]
  const preferred = hostDefault?.selectable
    ? hostDefault
    : accelerator && accelerator.vramMB >= MIN_ACCELERATOR_VRAM_MB
      ? accelerator
      : (candidates.find((c) => c.selectable && c.backend === 'cpu') ??
        accelerator ??
        candidates.find((c) => c.selectable) ??
        candidates[candidates.length - 1])
  return { candidates, defaultSelection: selectionOf(preferred) }
}

export function parseShellArgs(input: string): { args: string[]; error?: string } {
  const args: string[] = []
  let token = ''
  let started = false
  let quote = ''
  for (let index = 0; index < input.length; index++) {
    const char = input[index]
    if (quote) {
      if (char === quote) quote = ''
      else token += char
    } else if (char === "'" || char === '"') {
      quote = char
    } else if (/\s/.test(char)) {
      if (started) args.push(token)
      token = ''
      started = false
      continue
    } else if (/[&;()|<>#]/.test(char)) {
      return { args, error: '启动参数包含 shell 控制符、重定向或注释，请只填写普通命令行参数' }
    } else {
      token += char
    }
    started = true
  }
  if (quote) return { args, error: '命令行引号未闭合' }
  if (started) args.push(token)
  return { args }
}

export function getRuntimePackageVersion(
  runtime: LaunchRuntimeFacts,
  ...names: string[]
): string | undefined {
  const normalize = (name: string) => name.toLowerCase().replace(/[_.]/g, '-')
  const lookup = new Set(names.map(normalize))
  return runtime.packages?.find((pkg) => lookup.has(normalize(pkg.name)))?.version
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function parseProbePayload(value: unknown): Record<string, unknown> | undefined {
  if (isRecord(value)) return value
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const candidates = new Set<string>([trimmed])
  for (const line of trimmed.split(/\r?\n/).reverse()) {
    const candidate = line.trim()
    if (candidate.startsWith('{') && candidate.endsWith('}')) candidates.add(candidate)
  }
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate)
      if (isRecord(parsed)) return parsed
    } catch {
      // ignore non-JSON lines
    }
  }
  return undefined
}

export function getPythonProbeDetails(
  probe?: PythonProbeResult
): Record<string, unknown> | undefined {
  const details = parseProbePayload(probe?.details)
  const stdoutDetails = parseProbePayload(probe?.stdout)
  if (
    details &&
    ![...PROBE_SIGNAL_KEYS].some((key) => key in details) &&
    ('stdout' in details ||
      'stderr' in details ||
      'success' in details ||
      'duration_ms' in details) &&
    stdoutDetails
  ) {
    return stdoutDetails
  }
  return details ?? stdoutDetails
}

export function buildLocalWebviewUrl({
  host,
  port,
  defaultHost = '127.0.0.1',
  defaultPort
}: {
  host?: unknown
  port?: unknown
  defaultHost?: string
  defaultPort: number
}): string {
  const rawHost = typeof host === 'string' && host.trim() ? host.trim() : defaultHost
  const normalizedHost =
    rawHost === '0.0.0.0' || rawHost === '::' || rawHost === '[::]' ? '127.0.0.1' : rawHost
  const formattedHost =
    normalizedHost.startsWith('[') && normalizedHost.endsWith(']')
      ? normalizedHost
      : normalizedHost.includes(':')
        ? `[${normalizedHost}]`
        : normalizedHost
  const numPort = typeof port === 'number' ? port : Number(port)
  const resolvedPort =
    Number.isInteger(numPort) && numPort >= 1 && numPort <= 65535 ? numPort : defaultPort
  return `http://${formattedHost}:${resolvedPort}`
}

export function createLaunchCheck(
  id: string,
  stage: LaunchCheckResult['stage'],
  passed: boolean,
  severity: LaunchCheckResult['severity'],
  message: string,
  suggestion?: string,
  actions?: LaunchCheckResult['actions']
): LaunchCheckResult {
  return {
    id,
    stage,
    passed,
    severity,
    message,
    suggestion,
    actions
  }
}

export const pureLaunchHelpers: LaunchHelpers = {
  resolvePath,
  isWindowsPlatform,
  selectLaunchCapability,
  parseShellArgs,
  getRuntimePackageVersion,
  getPythonProbeDetails,
  buildLocalWebviewUrl,
  createLaunchCheck
}
