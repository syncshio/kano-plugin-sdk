import type { PluginEnginesManifest } from './manifest/plugin-manifest'

interface Semver {
  major: number
  minor: number
  patch: number
  prerelease: string
}

export interface RuntimeVersionSet {
  kano: string
  pluginSdk: string
}

export interface EngineCompatibilityResult {
  compatible: boolean
  errors: string[]
}

const ANY_RANGES = new Set(['', '*', 'x', 'X'])

function parseSemver(version: string): Semver | null {
  const normalized = version.trim().replace(/^v/i, '').split('+')[0]
  const [core, prerelease = ''] = normalized.split('-', 2)
  const parts = core.split('.')

  if (
    !/^\d+(?:\.\d+){0,2}(?:-[0-9A-Za-z.-]+)?$/.test(normalized) ||
    parts.length > 3 ||
    parts.some((part) => part !== '' && !/^\d+$/.test(part))
  ) {
    return null
  }

  return {
    major: Number(parts[0] ?? 0),
    minor: Number(parts[1] ?? 0),
    patch: Number(parts[2] ?? 0),
    prerelease
  }
}

function compareSemver(left: Semver, right: Semver): number {
  for (const key of ['major', 'minor', 'patch'] as const) {
    if (left[key] > right[key]) return 1
    if (left[key] < right[key]) return -1
  }

  if (left.prerelease === right.prerelease) return 0
  if (!left.prerelease) return 1
  if (!right.prerelease) return -1
  const a = left.prerelease.split('.')
  const b = right.prerelease.split('.')
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    if (a[index] === b[index]) continue
    if (a[index] === undefined) return -1
    if (b[index] === undefined) return 1
    const an = /^\d+$/.test(a[index])
    const bn = /^\d+$/.test(b[index])
    if (an && bn) return Number(a[index]) - Number(b[index])
    if (an !== bn) return an ? -1 : 1
    return a[index] < b[index] ? -1 : 1
  }
  return 0
}

function incrementMajor(version: Semver): Semver {
  return { major: version.major + 1, minor: 0, patch: 0, prerelease: '' }
}

function incrementMinor(version: Semver): Semver {
  return { major: version.major, minor: version.minor + 1, patch: 0, prerelease: '' }
}

function incrementPatch(version: Semver): Semver {
  return { major: version.major, minor: version.minor, patch: version.patch + 1, prerelease: '' }
}

function satisfiesComparator(version: Semver, operator: string, target: Semver): boolean {
  const comparison = compareSemver(version, target)

  switch (operator) {
    case '>':
      return comparison > 0
    case '>=':
      return comparison >= 0
    case '<':
      return comparison < 0
    case '<=':
      return comparison <= 0
    case '=':
    default:
      return comparison === 0
  }
}

function satisfiesCaretRange(version: Semver, target: Semver): boolean {
  const upper =
    target.major > 0
      ? incrementMajor(target)
      : target.minor > 0
        ? incrementMinor(target)
        : incrementPatch(target)

  return compareSemver(version, target) >= 0 && compareSemver(version, upper) < 0
}

function satisfiesTildeRange(version: Semver, target: Semver): boolean {
  const upper = incrementMinor(target)
  return compareSemver(version, target) >= 0 && compareSemver(version, upper) < 0
}

function satisfiesWildcardRange(version: Semver, token: string): boolean {
  const parts = token.trim().replace(/^v/i, '').split('.')
  const wildcardIndex = parts.findIndex((part) => part === '*' || /^x$/i.test(part))
  if (wildcardIndex === -1) {
    return false
  }

  const floor = parseSemver(
    parts.map((part) => (part === '*' || /^x$/i.test(part) ? '0' : part)).join('.')
  )
  if (!floor) {
    return false
  }

  const upper =
    wildcardIndex === 0 ? null : wildcardIndex === 1 ? incrementMajor(floor) : incrementMinor(floor)

  return compareSemver(version, floor) >= 0 && (!upper || compareSemver(version, upper) < 0)
}

function satisfiesToken(version: Semver, token: string): boolean {
  const trimmed = token.trim()
  if (ANY_RANGES.has(trimmed)) {
    return true
  }

  if (trimmed.includes('*') || /(^|\.)x(\.|$)/i.test(trimmed)) {
    return satisfiesWildcardRange(version, trimmed)
  }

  const prefixed = trimmed.match(/^(\^|~)(.+)$/)
  if (prefixed) {
    const target = parseSemver(prefixed[2])
    if (!target) return false
    return prefixed[1] === '^'
      ? satisfiesCaretRange(version, target)
      : satisfiesTildeRange(version, target)
  }

  const comparator = trimmed.match(/^(>=|<=|>|<|=)?\s*(.+)$/)
  if (!comparator) {
    return false
  }

  const target = parseSemver(comparator[2])
  return target ? satisfiesComparator(version, comparator[1] ?? '=', target) : false
}

export function satisfiesVersionRange(versionValue: string, range: string): boolean {
  const version = parseSemver(versionValue)
  if (!version) {
    return false
  }

  return range
    .split('||')
    .map((part) => part.trim())
    .some((part) => part.split(/\s+/).every((token) => satisfiesToken(version, token)))
}

export function validatePluginEngineCompatibility(
  engines: PluginEnginesManifest | undefined,
  versions: RuntimeVersionSet
): EngineCompatibilityResult {
  const errors: string[] = []

  if (engines?.kano && !satisfiesVersionRange(versions.kano, engines.kano)) {
    errors.push(`engines.kano 要求 ${engines.kano}，当前 Kano 版本为 ${versions.kano}`)
  }

  if (engines?.pluginSdk && !satisfiesVersionRange(versions.pluginSdk, engines.pluginSdk)) {
    errors.push(
      `engines.pluginSdk 要求 ${engines.pluginSdk}，当前插件 SDK 版本为 ${versions.pluginSdk}`
    )
  }

  return {
    compatible: errors.length === 0,
    errors
  }
}

export function compareStableVersions(left: string, right: string): number {
  if (![left, right].every((value) => /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value)))
    throw new Error('插件市场仅接受 major.minor.patch 稳定版本')
  return compareSemver(parseSemver(left)!, parseSemver(right)!)
}
