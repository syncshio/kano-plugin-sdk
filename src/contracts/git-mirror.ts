import { defineService } from '../api/contributions'

export type GitMirrorOperation =
  'app-install' | 'extension-install' | 'git-import' | 'plugin-clone' | 'git-update' | 'raw-file'

export interface GitMirrorResolveContext {
  /** High-level operation initiating the Git or raw file request */
  operation?: GitMirrorOperation
  /** Related app plugin ID when known (e.g. 'comfyui', 'sd-webui') */
  pluginId?: string
  /** Related app instance ID when known */
  appId?: string
}

export interface GitMirrorResolution {
  /** Rewritten transport URL used to perform the actual clone / fetch / pull / raw GET */
  mirrorUrl: string
  /** Normalized canonical upstream URL preserved as local git `origin` */
  canonicalUrl: string
  /** Human-readable mirror label (e.g. 'ComfyUI（极狐镜像）', 'GitHub 加速前缀') */
  label?: string
  /** Whether the host/backend may fall back to canonicalUrl when the mirror fails or lags */
  fallbackToOrigin?: boolean
}

export interface GitMirrorStatusSummary {
  /** Whether mirroring is currently enabled */
  enabled: boolean
  /** Concise single-line label describing the active mirror configuration */
  summary: string
  /** Number of active repository-specific mirror entries */
  repoMirrorCount: number
  /** Active generic GitHub mirror prefix, if configured */
  prefixMirror?: string
}

export interface GitMirrorService {
  /**
   * Resolves a Git repository URL to a transport-level mirror URL (insteadOf semantics).
   * Returns null or undefined when no mirror applies (direct connection).
   */
  resolveGitUrl(
    url: string,
    context?: GitMirrorResolveContext
  ): GitMirrorResolution | null | undefined | Promise<GitMirrorResolution | null | undefined>
  /**
   * Optionally resolves raw repository file URLs (e.g. raw.githubusercontent.com for
   * extension market lists) to a mirrored URL.
   */
  resolveRawUrl?(
    url: string,
    context?: GitMirrorResolveContext
  ): GitMirrorResolution | null | undefined | Promise<GitMirrorResolution | null | undefined>
  /** Returns a concise live status snapshot for host UI hints */
  getStatus?(): GitMirrorStatusSummary
  /** Opens the mirror plugin's configuration UI */
  openSettings?(): void | Promise<void>
}

export const GitMirror = defineService<GitMirrorService>('kano:git-mirror')
