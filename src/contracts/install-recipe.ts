import type { BinaryInstalledVersion } from './providers'

export type MarketItemKind = 'app' | 'bundle'

export interface InstallVariable {
  id: string
  label: string
  type: 'string' | 'select'
  default?: string
  defaultWhen?: { when: RecipeCondition; value: string }[]
  options?: { label: string; value: string; when?: RecipeCondition }[]
  required?: boolean
  description?: string
}
export type RecipeCondition =
  | { os: string[] }
  | { arch: string[] }
  | { gpuVendor: string[] }
  | { varEquals: { var: string; value: string } }
  | { and: RecipeCondition[] }
  | { or: RecipeCondition[] }
  | { not: RecipeCondition }

type Step<T extends string, P> = { type: T; label: string; params: P }
export type RecipeOperation =
  | Step<
      'node.ensureRuntime',
      {
        version: string
        url: string
        sha256: string
        format: 'zip' | 'tar.gz'
        strip_components?: number
      }
    >
  | Step<
      'npm.install',
      {
        app_path: string
        node_version?: string
        node_path?: string
        packages: string[]
        registry?: string
      }
    >
  | Step<'download', { url: string; path: string; sha256: string }>
  | Step<
      'archive.extract',
      {
        path: string
        destination: string
        format: 'zip' | 'tar.gz'
        strip_components?: number
        merge?: boolean
        if_missing?: boolean
      }
    >
  | Step<
      'git.clone',
      {
        url: string
        path: string
        branch?: string
        depth?: number
        recurse_submodules?: boolean
        if_missing?: boolean
      }
    >
  | Step<'git.checkout', { path: string; ref: string; fetch?: boolean }>
  | Step<'python.verify', { python_path: string; version: string }>
  | Step<
      'python.ensureEnvironment',
      { app_path: string; version: string; backend?: string; source?: string; index?: string }
    >
  | Step<'python.createVenv', { python_path: string; venv_path: string; if_missing?: boolean }>
  | Step<
      'pip.install',
      { python_path: string; packages: string[]; index?: string; extra_args?: string[] }
    >
  | Step<
      'pip.installRequirements',
      {
        python_path: string
        requirements_path: string
        index?: string
        constraints_path?: string
        constraints?: string[]
      }
    >

export type RecipeStep =
  | (RecipeOperation & { when?: RecipeCondition })
  | { type: 'group'; label: string; when?: RecipeCondition; steps: RecipeStep[] }

export interface RecipeWorkflow {
  steps: RecipeStep[]
  result: {
    pythonPath?: string
    nodeVersion?: string
    params?: Record<string, unknown>
    env?: Record<string, string>
    binaryVersion?: BinaryInstalledVersion
  }
}
export interface RecipeRecommendedModel {
  name: string
  url: string
  directory: string
  filename?: string
  sha256?: string
  size?: number
  description?: string
}

export interface InstallRecipe {
  schemaVersion: 1
  id: string
  version: string
  kind: MarketItemKind
  name: string
  pluginId: string
  platforms: { os: string; arch: string; minVersion?: string }[]
  variables?: InstallVariable[]
  install?: RecipeWorkflow
  apply?: RecipeWorkflow & { target: { gitRemote?: string } }
  recommendedModels?: RecipeRecommendedModel[]
}
