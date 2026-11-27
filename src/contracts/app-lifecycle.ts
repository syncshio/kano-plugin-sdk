import type { AppLaunchPlan } from './launch-pipeline'
import type { LaunchSubPhase, LaunchSessionStatus } from './session'

interface LaunchEventIdentity {
  appId: string
  runId: string
  seq: number
}

export interface AppLifecycleEventMap {
  'launch:phase-changed': LaunchEventIdentity & {
    phase: LaunchSubPhase
    previousPhase: LaunchSubPhase
    status: LaunchSessionStatus
  }
  'launch:diagnostics-updated': LaunchEventIdentity & { plan: AppLaunchPlan | null; error?: string }
  'launch:will-start': LaunchEventIdentity & { plan: AppLaunchPlan }
  'launch:started': LaunchEventIdentity & { pid?: string; executionId?: string }
  'launch:output': LaunchEventIdentity & {
    stream: 'stdout' | 'stderr' | 'system'
    content: string
    formatted: string
  }
  'launch:ready': LaunchEventIdentity & { webUrl?: string }
  'launch:stopped': LaunchEventIdentity & { reason?: 'user' | 'process-exited' | 'cancelled' }
  'launch:failed': LaunchEventIdentity & { error: string; stopReason?: string }
  'install:started': {
    appId?: string
    sessionId: string
  }
  'install:step-progress': {
    appId?: string
    sessionId: string
    stepId: string
    progress?: number
    message?: string
  }
  'install:completed': {
    appId?: string
    sessionId: string
  }
  'install:failed': {
    appId?: string
    sessionId: string
    error: string
  }
  'install:cancelled': {
    appId?: string
    sessionId: string
    reason?: string
  }
  'download:started': {
    appId?: string
    downloadId: string
  }
  'download:progress': {
    appId?: string
    downloadId: string
    progress: number
  }
  'download:paused': {
    appId?: string
    downloadId: string
  }
  'download:completed': {
    appId?: string
    downloadId: string
  }
  'download:failed': {
    appId?: string
    downloadId: string
    error: string
  }
  'app:registered': {
    appId: string
    pluginId: string
  }
  'app:unregistered': {
    appId: string
    pluginId: string
  }
  'app:params-changed': {
    appId: string
    pluginId: string
    params: Record<string, unknown>
  }
  'extension:installed': {
    appId: string
    extensionId: string
  }
  'extension:uninstalled': {
    appId: string
    extensionId: string
  }
  'extension:updated': {
    appId: string
    extensionId: string
  }
  'extension:toggled': {
    appId: string
    extensionId: string
    enabled: boolean
  }
}

export type AppLifecycleEventName = keyof AppLifecycleEventMap
