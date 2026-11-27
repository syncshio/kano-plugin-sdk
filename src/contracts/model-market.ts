import type { PluginApi } from '../api/types'

/** Platform-neutral model catalog. IDs are opaque and scoped to their provider. */
export type ModelType =
  | 'checkpoint'
  | 'lora'
  | 'lycoris'
  | 'vae'
  | 'embedding'
  | 'hypernetwork'
  | 'controlnet'
  | 'upscaler'
  | 'llm'
  | 'tts'
  | 'other'

export interface MarketModelFile {
  id: string
  name: string
  format: string
  /** Bytes, not KiB. Zero means unknown. */
  size: number
  /** False when this file is listed for reference but cannot be downloaded. */
  downloadable?: boolean
  primary?: boolean
  sha256?: string
  metadata?: Record<string, unknown>
}
export interface MarketModelVersion {
  id: string
  name: string
  baseModel?: string
  files: MarketModelFile[]
  thumbnails?: string[]
  triggerWords?: string[]
  changelog?: string
  /** Optional sanitized-by-host HTML version of changelog when platform returns rich text. */
  changelogHtml?: string
  createdAt: string
}
export interface MarketModelSummary {
  id: string
  name: string
  author: string
  type: ModelType
  baseModel: string
  tags: string[]
  thumbnails: string[]
  downloadCount: number
  rating: number
  updatedAt: string
  pageUrl?: string
  availability?: string
}
export interface MarketModelItem extends MarketModelSummary {
  /** Plain text or Markdown description (see descriptionFormat). */
  description: string
  /** Optional raw platform HTML; host sanitizes via DOMPurify before rendering. */
  descriptionHtml?: string
  /** Rendering format hint for model description. Defaults to 'plain'. */
  descriptionFormat?: 'plain' | 'html' | 'markdown'
  createdAt: string
  versions: MarketModelVersion[]
}
export interface ModelMarketQuery {
  search: string
  searchBy: 'name' | 'author' | 'tag'
  types: ModelType[]
  baseModels: string[]
  sort: string
  period: string
  cursor?: string
  limit: number
}
export interface ModelMarketPage {
  items: MarketModelSummary[]
  /** Opaque continuation token; omitted when there are no more results. */
  nextCursor?: string
  total?: number
}
export interface ModelMarketContext {
  readonly api: PluginApi
  signal: AbortSignal
  /** Host transport: HTTPS GET, declared origins only, session credentials injected by host. */
  http: {
    getJson(url: string): Promise<unknown>
    /** JSON resource plus the next page advertised by the HTTP Link header. */
    getJsonPage?(url: string): Promise<{ data: unknown; next?: string }>
    /** Plain-text / Markdown resource (e.g. repository README) on declared origins. */
    getText?(url: string): Promise<string>
    /** Resolve an authenticated endpoint to a public/signed URL without downloading its body. */
    resolveDownload(url: string): Promise<string>
  }
}
export interface ModelMarketProvider {
  id: string
  name: string
  homepage: string
  /** Exact HTTPS origins permitted for metadata and authenticated requests. */
  apiOrigins: string[]
  capabilities: {
    types: ModelType[]
    baseModels: string[]
    searchBy: ModelMarketQuery['searchBy'][]
    sorts: Array<{ label: string; value: string }>
    periods?: Array<{ label: string; value: string }>
    apiKey?: { label: string; helpUrl: string }
  }
  search(query: ModelMarketQuery, context: ModelMarketContext): Promise<ModelMarketPage>
  getDetail(id: string, context: ModelMarketContext): Promise<MarketModelItem>
  /** Resolve the exact selected file at click time. Do not start a download here. */
  resolveDownload(
    selection: { modelId: string; versionId: string; fileId: string },
    context: ModelMarketContext
  ): Promise<{ url: string; filename: string; size?: number }>
}
