import type { Component } from 'vue'
import type { PluginApi } from '../api/types'
import type { AppInstance } from './app-context'

/** Files are local browser Files, even when the selected app runs on an SSH server. */
export interface DropPayload {
  files: File[]
  text: string
  types: string[]
  app: AppInstance | null
}

export interface DropPreview {
  title: string
  maximizable?: boolean
  component: Component
  props?: Record<string, unknown>
}

export interface DropHandlerRegistration {
  id: string
  label: string
  /** App handlers run only in this plugin's selected workspace, before window handlers. */
  scope: 'app' | 'window'
  accept: {
    /** Case insensitive extensions, including the leading dot. All files must match. */
    extensions?: string[]
    /** Exact MIME types, or text/plain / text/uri-list for text drops. */
    mimeTypes?: string[]
  }
  /** Optional synchronous refinement, called only after the drop data is readable. */
  matches?(payload: DropPayload, api: PluginApi): boolean
  handle(payload: DropPayload, api: PluginApi): void | DropPreview | Promise<void | DropPreview>
}
