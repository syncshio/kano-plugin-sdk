import {
  getCurrentScope,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
  type Ref,
  type ShallowRef
} from 'vue'
import type { PluginApi, PluginDownload, PluginHardwareSnapshot } from '../api/types'
import type { LaunchSessionEvent, LaunchSessionState } from '../contracts/session'

function autoDispose(fn: () => void): void {
  if (getCurrentScope()) {
    onScopeDispose(fn)
  }
}

export interface UsePluginSettingsReturn<T extends Record<string, unknown>> {
  settings: Ref<T>
  loading: Ref<boolean>
  saving: Ref<boolean>
  error: Ref<string>
  update: <K extends keyof T & string>(key: K, value: T[K]) => Promise<boolean>
  reload: () => Promise<void>
  dispose: () => void
}

/**
 * Race-safe reactive plugin settings helper with automatic Vue scope cleanup and optimistic updates.
 */
export function usePluginSettings<T extends Record<string, unknown> = Record<string, unknown>>(
  api: Pick<PluginApi, 'settings'>,
  defaults?: T
): UsePluginSettingsReturn<T> {
  const baseDefaults = { ...(defaults ?? ({} as T)) }
  const settings = ref<T>({ ...baseDefaults }) as Ref<T>
  const loading = ref(true)
  const saving = ref(false)
  const error = ref('')
  let revision = 0
  let disposed = false

  function applySnapshot(stored: Record<string, unknown>): void {
    const next: Record<string, unknown> = { ...baseDefaults }
    for (const [key, value] of Object.entries(stored)) {
      if (value !== undefined) {
        next[key] = value
      }
    }
    settings.value = next as T
  }

  const token = api.settings.onChange((stored) => {
    if (disposed) return
    revision++
    loading.value = false
    applySnapshot(stored)
  })

  async function reload(): Promise<void> {
    if (disposed) return
    const currentRevision = revision
    loading.value = true
    error.value = ''
    try {
      const stored = await api.settings.getAll()
      if (!disposed && currentRevision === revision) {
        applySnapshot(stored)
      }
    } catch (reason) {
      if (!disposed && currentRevision === revision) {
        error.value = reason instanceof Error ? reason.message : '无法读取插件设置'
      }
    } finally {
      if (!disposed && currentRevision === revision) {
        loading.value = false
      }
    }
  }

  async function update<K extends keyof T & string>(key: K, value: T[K]): Promise<boolean> {
    if (disposed) return false
    const previous = settings.value[key]
    revision++
    settings.value = { ...settings.value, [key]: value }
    saving.value = true
    error.value = ''
    try {
      await api.settings.set(key, value)
      return true
    } catch (reason) {
      if (!disposed) {
        settings.value = { ...settings.value, [key]: previous }
        error.value = reason instanceof Error ? reason.message : '无法保存插件设置'
      }
      return false
    } finally {
      if (!disposed) {
        saving.value = false
      }
    }
  }

  function dispose(): void {
    if (disposed) return
    disposed = true
    token.dispose()
  }

  autoDispose(dispose)
  void reload()

  return {
    settings,
    loading,
    saving,
    error,
    update,
    reload,
    dispose
  }
}

export interface UsePluginStorageReturn<T> {
  value: Ref<T>
  loading: Ref<boolean>
  saving: Ref<boolean>
  error: Ref<string>
  save: (next: T) => Promise<boolean>
  remove: () => Promise<boolean>
  reload: () => Promise<void>
}

/**
 * Reactive wrapper around api.storage for a single typed key.
 */
export function usePluginStorage<T>(
  api: Pick<PluginApi, 'storage'>,
  key: string,
  defaultValue: T
): UsePluginStorageReturn<T> {
  const value = ref<T>(defaultValue) as Ref<T>
  const loading = ref(true)
  const saving = ref(false)
  const error = ref('')
  let revision = 0
  let disposed = false

  autoDispose(() => {
    disposed = true
  })

  async function reload(): Promise<void> {
    if (disposed) return
    const currentRevision = revision
    loading.value = true
    error.value = ''
    try {
      const stored = await api.storage.get<T>(key)
      if (!disposed && currentRevision === revision) {
        value.value = stored ?? defaultValue
      }
    } catch (reason) {
      if (!disposed && currentRevision === revision) {
        error.value = reason instanceof Error ? reason.message : '无法读取插件存储'
      }
    } finally {
      if (!disposed && currentRevision === revision) {
        loading.value = false
      }
    }
  }

  async function save(next: T): Promise<boolean> {
    if (disposed) return false
    const previous = value.value
    revision++
    value.value = next
    saving.value = true
    error.value = ''
    try {
      await api.storage.set(key, next)
      return true
    } catch (reason) {
      if (!disposed) {
        value.value = previous
        error.value = reason instanceof Error ? reason.message : '无法写入插件存储'
      }
      return false
    } finally {
      if (!disposed) {
        saving.value = false
      }
    }
  }

  async function remove(): Promise<boolean> {
    if (disposed) return false
    const previous = value.value
    revision++
    value.value = defaultValue
    saving.value = true
    error.value = ''
    try {
      await api.storage.delete(key)
      return true
    } catch (reason) {
      if (!disposed) {
        value.value = previous
        error.value = reason instanceof Error ? reason.message : '无法删除插件存储'
      }
      return false
    } finally {
      if (!disposed) {
        saving.value = false
      }
    }
  }

  void reload()

  return {
    value,
    loading,
    saving,
    error,
    save,
    remove,
    reload
  }
}

export interface UseHardwareSnapshotReturn {
  snapshot: ShallowRef<PluginHardwareSnapshot | null>
  refreshing: Ref<boolean>
  error: Ref<string>
  refresh: () => Promise<void>
  dispose: () => void
}

/**
 * Reactive hardware telemetry observer with automatic scope disposal.
 */
export function useHardwareSnapshot(api: Pick<PluginApi, 'system'>): UseHardwareSnapshotReturn {
  const snapshot = shallowRef<PluginHardwareSnapshot | null>(api.system.getSnapshot?.() ?? null)
  const refreshing = ref(false)
  const error = ref('')
  let disposed = false

  const token = api.system.observeHardware((sample) => {
    if (!disposed) {
      snapshot.value = sample
    }
  })

  async function refresh(): Promise<void> {
    if (disposed || refreshing.value) return
    refreshing.value = true
    error.value = ''
    try {
      await api.system.refresh()
    } catch (reason) {
      if (!disposed) {
        error.value = reason instanceof Error ? reason.message : '刷新硬件状态失败'
      }
    } finally {
      if (!disposed) {
        refreshing.value = false
      }
    }
  }

  function dispose(): void {
    if (disposed) return
    disposed = true
    token.dispose()
  }

  autoDispose(dispose)

  return {
    snapshot,
    refreshing,
    error,
    refresh,
    dispose
  }
}

export interface UseLaunchSessionReturn {
  state: ShallowRef<LaunchSessionState | null>
  events: ShallowRef<readonly LaunchSessionEvent[]>
  dispose: () => void
}

/**
 * Reactive launch session observer for an owned application instance.
 */
export function useLaunchSession(
  api: Pick<PluginApi, 'sessions'>,
  appId: string | (() => string | undefined)
): UseLaunchSessionReturn {
  const state = shallowRef<LaunchSessionState | null>(null)
  const events = shallowRef<readonly LaunchSessionEvent[]>([])
  let activeCleanup: (() => void) | undefined
  let disposed = false

  function connect(targetId: string | undefined): void {
    activeCleanup?.()
    activeCleanup = undefined
    if (disposed || !targetId) {
      state.value = null
      events.value = []
      return
    }
    const handle = api.sessions.launch.get(targetId)
    if (!handle) {
      state.value = null
      events.value = []
      return
    }
    state.value = handle.getState()
    events.value = handle.events.snapshot()
    const subscription = handle.events.on(() => {
      if (disposed) return
      state.value = handle.getState()
      events.value = handle.events.snapshot()
    })
    activeCleanup = () => subscription.dispose()
  }

  const stopWatch =
    typeof appId === 'function'
      ? watch(appId, (nextId) => connect(nextId), { immediate: true })
      : (connect(appId), undefined)

  function dispose(): void {
    if (disposed) return
    disposed = true
    stopWatch?.()
    activeCleanup?.()
    activeCleanup = undefined
  }

  autoDispose(dispose)

  return {
    state,
    events,
    dispose
  }
}

export interface UseDownloadsReturn {
  downloads: ShallowRef<readonly PluginDownload[]>
  enqueue: PluginApi['downloads']['enqueue']
  dispose: () => void
}

/**
 * Reactive download queue observer with automatic scope disposal.
 */
export function useDownloads(api: Pick<PluginApi, 'downloads'>): UseDownloadsReturn {
  const downloads = shallowRef<readonly PluginDownload[]>(api.downloads.list())
  let disposed = false

  const token = api.downloads.observe((items) => {
    if (!disposed) {
      downloads.value = items
    }
  })

  function dispose(): void {
    if (disposed) return
    disposed = true
    token.dispose()
  }

  autoDispose(dispose)

  return {
    downloads,
    enqueue: (input) => api.downloads.enqueue(input),
    dispose
  }
}
