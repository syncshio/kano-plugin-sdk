import type { Component, FunctionalComponent } from 'vue'
import { defineService } from '../api/contributions'
import type { PluginApi, PluginSubscriptionToken } from '../api/types'
import type { AppInstance } from './app-context'

export interface GalleryLora {
  name: string
  weight?: string
}

export interface GalleryDetails {
  sourceFormat?: 'comfyui' | 'sd-webui' | 'novelai' | 'other' | 'none'
  positive?: string
  negative?: string
  raw?: string
  rawMetadata?: Record<string, string>
  samples?: { title: string; values: { label: string; value: string }[] }[]
  models?: string[]
  loras?: GalleryLora[]
  nodeCount?: number
  nodeTypes?: string[]
  hasWorkflow?: boolean
  actions?: FunctionalComponent<{
    disabled: boolean
    onActive(active: boolean): void
    onClose(): void
  }>
}

export interface GalleryRoot {
  label: string
  path: string
  kind?: 'app' | 'extra' | 'custom'
  appId?: string
  appName?: string
  pluginId?: string
}

export interface GallerySource {
  root: string
  configPath?: string
  appId?: string
  appName?: string
  pluginId?: string
  extraRoots?(): Promise<GalleryRoot[]>
  describe(metadata: Record<string, string>, name: string): GalleryDetails
  openModelMarket?(query: string): Promise<void> | void
}

export interface RegisteredGalleryInstance {
  appId: string
  appName: string
  pluginId: string
  source: GallerySource
}

export interface GallerySourceProvider {
  pluginId: string
  list(): RegisteredGalleryInstance[]
}

export interface GalleryOpenTarget {
  path: string
  appId?: string
  pluginId?: string
  rootPath?: string
}

export interface OutputGalleryService {
  page: Component
  connectApp(
    api: PluginApi,
    sourceFor: (getApp: () => AppInstance, api: PluginApi) => GallerySource
  ): PluginSubscriptionToken
  registerProvider?(provider: GallerySourceProvider): PluginSubscriptionToken
  notifyProvidersChanged?(): void
  openFile?(target: GalleryOpenTarget): Promise<void>
}

export const OutputGallery = defineService<OutputGalleryService>('kano:output-gallery')

/** Subscribe an application plugin's instances to the shared output gallery service. */
export function connectOutputGallery(
  api: PluginApi,
  sourceFor: (getApp: () => AppInstance, api: PluginApi) => GallerySource
): PluginSubscriptionToken {
  let bound: PluginSubscriptionToken | undefined
  const watchToken = api.services.watch(OutputGallery, ([gallery]) => {
    bound?.dispose()
    bound = gallery?.connectApp(api, sourceFor)
  })
  return {
    id: watchToken.id,
    dispose() {
      bound?.dispose()
      bound = undefined
      watchToken.dispose()
    }
  }
}
