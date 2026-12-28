import type { GalleryLora } from './output-gallery'

export type GalleryAssetKind = 'image' | 'video' | 'audio' | 'model3d' | 'document'

export interface GalleryMediaMeta {
  duration_ms?: number
  fps?: number
  sample_rate?: number
  channels?: number
  bitrate?: number
  codec?: string
  has_audio?: boolean
  animated?: boolean
  vertices?: number
  faces?: number
  materials?: number
  textures?: number
  animations?: number
  format?: string
  bounds_size?: [number, number, number]
  has_bounds?: boolean
  line_count?: number
  char_count?: number
  excerpt?: string
}

export interface GallerySampleParam {
  label: string
  value: string
}

export interface GallerySampleGroup {
  title: string
  values: GallerySampleParam[]
}

export interface GalleryParsedMetadata {
  source_format: 'comfyui' | 'sd-webui' | 'novelai' | 'other' | 'none'
  positive?: string
  negative?: string
  models?: string[]
  loras?: GalleryLora[]
  samples?: GallerySampleGroup[]
  sampler?: string
  scheduler?: string
  steps?: string
  cfg?: string
  seed?: string
  node_types?: string[]
  node_count?: number
  has_workflow?: boolean
  raw_parameters?: string
  raw_metadata?: Record<string, string>
}

export type GalleryTagColor = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

export interface GalleryTag {
  id: number
  name: string
  color: GalleryTagColor
  count: number
}

export interface GalleryFileItem {
  path: string
  root_path: string
  dir_path: string
  rel_dir: string
  name: string
  ext: string
  kind: GalleryAssetKind
  size: number
  mod_time: string
  mod_time_unix: number
  width: number
  height: number
  duration_ms?: number
  media_meta?: GalleryMediaMeta
  source_format: 'comfyui' | 'sd-webui' | 'novelai' | 'other' | 'none'
  positive?: string
  negative?: string
  has_prompt?: boolean
  models?: string[]
  loras?: GalleryLora[]
  sampler?: string
  seed?: string
  has_workflow: boolean
  favorite: boolean
  note?: string
  tag_ids?: number[]
}

export interface GalleryFileDetail {
  file: GalleryFileItem
  metadata: GalleryParsedMetadata
  text_content?: string
  text_truncated?: boolean
}

export interface GalleryFolderSummary {
  name: string
  path: string
  rel_path: string
  direct_count: number
  recursive_count: number
  has_children: boolean
}

export interface GalleryScanResult {
  total: number
  added: number
  updated: number
  removed: number
  duration_ms: number
  indexed_at: string
}

export interface GalleryQueryRequest {
  roots: string[]
  dir?: string
  recursive?: boolean
  search?: string
  kind?: 'all' | GalleryAssetKind
  /** Omit auxiliary documents before counting and paging recent media. */
  exclude_documents?: boolean
  source_format?: 'all' | 'comfyui' | 'sd-webui' | 'novelai' | 'with-workflow' | 'none'
  model?: string
  sampler?: string
  orientation?: 'all' | 'portrait' | 'landscape' | 'square'
  favorite_only?: boolean
  tag_ids?: number[]
  date_range?: 'all' | 'today' | '7d' | '30d'
  sort?:
    | 'latest'
    | 'oldest'
    | 'name-asc'
    | 'name-desc'
    | 'size-desc'
    | 'size-asc'
    | 'pixels-desc'
    | 'duration-desc'
    | 'duration-asc'
  limit?: number
  offset?: number
  lightweight?: boolean
}

export interface GalleryQueryResult {
  items: GalleryFileItem[]
  total: number
  has_more: boolean
  folders: GalleryFolderSummary[]
}

export interface GalleryFacetCount {
  value: string
  count: number
}

export interface GalleryFacetsResult {
  total: number
  favorite_count: number
  workflow_count: number
  kinds?: GalleryFacetCount[]
  sources: GalleryFacetCount[]
  models: GalleryFacetCount[]
  loras: GalleryFacetCount[]
  samplers: GalleryFacetCount[]
  tags: GalleryTag[]
}

export interface GalleryMoveResult {
  moved: Array<{ from: string; to: string }>
  failed: Array<{ path: string; error: string }>
}

export interface GalleryTrashResult {
  succeeded: string[]
  failed: Array<{ path: string; error: string }>
}

/** Execution-server multimodal asset index and batch operations. Requires permissions.gallery. */
export interface PluginGalleryApi {
  scan(roots: string[], force?: boolean): Promise<GalleryScanResult>
  query(request: GalleryQueryRequest): Promise<GalleryQueryResult>
  tree(root: string): Promise<GalleryFolderSummary[]>
  facets(params: {
    roots: string[]
    dir?: string
    recursive?: boolean
  }): Promise<GalleryFacetsResult>
  getDetail(path: string): Promise<GalleryFileDetail>
  setFavorite(paths: string[], favorite: boolean): Promise<{ ok: boolean }>
  setNote(path: string, note: string): Promise<{ ok: boolean }>
  listTags(roots?: string[]): Promise<GalleryTag[]>
  createTag(name: string, color?: GalleryTagColor): Promise<GalleryTag>
  updateTag(id: number, name: string, color?: GalleryTagColor): Promise<GalleryTag>
  deleteTag(id: number): Promise<{ ok: boolean }>
  tagFiles(paths: string[], addTagIds?: number[], removeTagIds?: number[]): Promise<{ ok: boolean }>
  renameFile(path: string, newName: string): Promise<{ path: string }>
  moveFiles(
    paths: string[],
    targetDir: string,
    copy?: boolean,
    targetRoot?: string
  ): Promise<GalleryMoveResult>
  trashFiles(paths: string[]): Promise<GalleryTrashResult>
  saveThumbnail?(path: string, dataBase64: string): Promise<{ ok: boolean }>
}
