import type { PluginSubscriptionToken } from '../api/types'
import type { AppStatus } from './app-context'

export interface SessionEvent {
  type: string
}

export interface SessionEventSubscriptionOptions {
  replay?: boolean
}

export interface SessionEventStream<TEvent extends SessionEvent> {
  on(
    handler: (event: TEvent) => void,
    options?: SessionEventSubscriptionOptions
  ): PluginSubscriptionToken
  snapshot(): readonly TEvent[]
}

export interface SessionHandle<TState, TEvent extends SessionEvent> {
  readonly id: string
  getState(): TState
  readonly events: SessionEventStream<TEvent>
}

export type LaunchSessionStatus = AppStatus

export type LaunchSubPhase =
  | 'idle'
  | 'planning'
  | 'preparing-env'
  | 'preflight'
  | 'spawning'
  | 'probing-ready'
  | 'ready'
  | 'readiness-failed'
  | 'stopping'

export interface LaunchSessionState {
  phase: LaunchSubPhase
  runId?: string
  submitted: boolean
  needsRestart?: boolean
  readinessError?: string
  status: LaunchSessionStatus
  /** True when the process was started outside Kano and detected via port/process probing. */
  external?: boolean
  processId?: string
  executionId?: string
  logs: string[]
  error?: string
  startedAt?: string
  webUrl?: string
}

export type LaunchSessionEvent =
  | { type: 'phase'; phase: LaunchSubPhase; previousPhase: LaunchSubPhase }
  | {
      type: 'status'
      status: LaunchSessionStatus
      previousStatus: LaunchSessionStatus
      processId?: string
      executionId?: string
    }
  | {
      type: 'error'
      error: string
    }
  | {
      type: 'web-url'
      webUrl?: string
    }
  | {
      type: 'log'
      log: string
    }
  | {
      type: 'logs-cleared'
    }
  | {
      type: 'reset'
    }

export interface PluginLaunchSessionsApi {
  get(appId: string): SessionHandle<LaunchSessionState, LaunchSessionEvent> | null
}

export interface PluginSessionsApi {
  launch: PluginLaunchSessionsApi
}
