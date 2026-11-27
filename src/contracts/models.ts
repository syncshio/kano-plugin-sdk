export interface ModelScanOptions {
  base_path: string
  paths: string[]
  extensions: string[]
  category: string
  min_size?: number
  max_size?: number
  magic_check?: {
    bytes_to_read: number
    pattern: string
  }
  parse_safetensors?: boolean
  recursive?: boolean
}

export interface ModelInfoFromBackend {
  id: string
  name: string
  file_name: string
  path: string
  full_path: string
  size: number
  size_formatted: string
  mod_time: string
  extension: string
  base_model?: string
  category: string
  kano_hash?: string
  sha256?: string
  preview_path?: string
  preview_url?: string
  preview_kind?: string
  dirty: boolean
  dirty_reasons?: string[]
  local_metadata_status?: string
  remote_metadata_status?: string
  metadata?: Record<string, unknown>
}

export interface ModelScanResult {
  models: ModelInfoFromBackend[]
  scan_time: string
  total_size: number
  count: number
}

export interface ModelCacheResult {
  cached: boolean
  models: ModelInfoFromBackend[]
  count: number
  dirty_count?: number
  total_size?: number
  cached_at?: string
  scan_time?: string
}

export interface ModelScanCompleteEvent {
  app_id: string
  category: string
  job_id?: string
  count: number
  dirty_count?: number
  total_size: number
  scan_time: string
  models: ModelInfoFromBackend[]
  warnings?: string[]
}

export interface ModelScanJob {
  id: string
  app_id: string
  category: string
  status: 'running' | 'completed' | 'failed' | 'cancelled'
  started_at: number
  finished_at?: number
  count: number
  total_size: number
  scan_time?: string
  warnings?: string[]
  error?: string
}

export interface ModelScanBackgroundResult {
  status: string
  job: ModelScanJob
  job_id: string
  reused?: boolean
}

export interface ModelHashDetail {
  kano_hash?: string
  sha256?: string
}

export interface ModelLocalDetail {
  status: 'missing' | 'ready' | 'error'
  parser?: string
  metadata?: Record<string, unknown>
  updated_at?: string
  error?: string
}

export interface ModelSourceDetail {
  source: string
  kind: string
  status: 'missing' | 'ready' | 'error'
  fetched_at?: string
  preview_url?: string
  preview_path?: string
  summary?: Record<string, unknown>
  raw?: Record<string, unknown>
  error?: string
}

export interface ModelDetailResult {
  model: ModelInfoFromBackend
  hash: ModelHashDetail
  local: ModelLocalDetail
  sources: ModelSourceDetail[]
}

export interface ModelRefreshResult {
  updated: number
  skipped: number
  failed: number
}

export interface ModelPreviewCacheResult {
  cached: boolean
  path?: string
}
