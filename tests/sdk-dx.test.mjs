import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { defineComponent, effectScope, h, nextTick } from 'vue'

test('importing /host before host initialization does not throw at top-level and pure helpers work', async () => {
  delete globalThis.__kanoPluginHost
  delete globalThis.__kanoPluginRuntimeModules
  const hostMod = await import('../dist/host.js')
  assert.equal(
    hostMod.resolvePath('/apps/comfy', 'models/checkpoints'),
    '/apps/comfy/models/checkpoints'
  )
  assert.deepEqual(hostMod.parseShellArgs('--listen "0.0.0.0" --port 8188'), {
    args: ['--listen', '0.0.0.0', '--port', '8188']
  })
  assert.equal(
    hostMod.buildLocalWebviewUrl({ host: '0.0.0.0', port: 8188, defaultPort: 7860 }),
    'http://127.0.0.1:8188'
  )
})

test('testing module mounts components using /host stubs and mock PluginApi without vi.mock', async () => {
  const { Button, CapacityMeter, FormField } = await import('../dist/host.js')
  const {
    createMockPluginApi,
    mountPluginComponent,
    button,
    click,
    cleanupMountedPluginComponents
  } = await import('../dist/testing.js')

  const mock = createMockPluginApi({
    pluginId: 'demo-plugin',
    initialSettings: { title: 'GPU 状态' }
  })

  const DemoWidget = defineComponent({
    props: { api: { type: Object, required: true } },
    setup(props) {
      return () =>
        h('div', [
          h(
            FormField,
            { label: '显存占用' },
            {
              default: ({ id }) => [
                h(CapacityMeter, { id, label: 'RTX 4090', percent: 75, description: '18 / 24 GiB' })
              ]
            }
          ),
          h(Button, {
            label: '发送通知',
            onClick: () => props.api.ui.toast.success('已触发')
          })
        ])
    }
  })

  const { root } = mountPluginComponent(DemoWidget, { api: mock.api })
  const meter = root.find((n) => n.tag === 'meter')
  assert.ok(meter)
  assert.equal(meter.props.value, 75)
  await click(button(root, '发送通知'))
  assert.equal(mock.toasts.length, 1)
  assert.equal(mock.toasts[0].title, '已触发')
  cleanupMountedPluginComponents()
})

test('composables handle race-safe settings, optimistic rollback, hardware updates, and scope disposal', async () => {
  const { usePluginSettings, useHardwareSnapshot } = await import('../dist/index.js')
  const { createMockPluginApi } = await import('../dist/testing.js')

  let resolveInitial
  const delayedGetAll = new Promise((r) => {
    resolveInitial = r
  })
  const mock = createMockPluginApi({
    overrides: {
      settings: {
        get: async () => false,
        getAll: () => delayedGetAll,
        set: async (key, val) => {
          if (key === 'failKey') throw new Error('写入受限')
          mock.settingsData[key] = val
        },
        onChange(fn) {
          mock._onChange = fn
          return {
            id: 'sub',
            dispose() {
              mock._disposed = true
            }
          }
        }
      }
    }
  })

  const scope = effectScope()
  const state = scope.run(() => {
    const settingsState = usePluginSettings(mock.api, { showVram: true, failKey: false })
    const hwState = useHardwareSnapshot(mock.api)
    return { settingsState, hwState }
  })

  // Push fresh change before delayed initial getAll resolves
  mock._onChange({ showVram: false, failKey: false })
  resolveInitial({ showVram: true, failKey: false })
  await delayedGetAll
  await nextTick()
  assert.equal(state.settingsState.settings.value.showVram, false)

  // Optimistic update rollback on error
  const ok = await state.settingsState.update('failKey', true)
  assert.equal(ok, false)
  assert.equal(state.settingsState.settings.value.failKey, false)
  assert.equal(state.settingsState.error.value, '写入受限')

  // Hardware observer
  mock.emitHardware({
    serverId: 'local',
    serverName: '本机',
    isRemote: false,
    connected: true,
    updatedAt: 100,
    cpuPercent: 12,
    memory: { usedBytes: 1024, totalBytes: 2048, usedPercent: 50 },
    gpus: []
  })
  assert.equal(state.hwState.snapshot.value?.cpuPercent, 12)

  scope.stop()
  assert.equal(mock._disposed, true)
})

test('error guards, gallery manifest permission, formatFileSize, Tailwind preset, and Vite/package checks work', async () => {
  const {
    PluginErrorCode,
    isNotFoundError,
    isPermissionError,
    isConflictError,
    isCancelledError,
    isTimeoutError,
    formatFileSize,
    validateRuntimePluginManifest
  } = await import('../dist/index.js')
  const { kanoTailwindPreset } = await import('../dist/tailwind.js')
  const { kanoPlugin, checkPluginProject, packPluginDirectory } = await import('../dist/vite.js')

  assert.equal(
    isNotFoundError(Object.assign(new Error('missing'), { code: PluginErrorCode.FILE_NOT_FOUND })),
    true
  )
  assert.equal(
    isPermissionError(Object.assign(new Error('denied'), { name: 'PluginPermissionError' })),
    true
  )
  assert.equal(
    isConflictError(Object.assign(new Error('busy'), { code: PluginErrorCode.CONFLICT })),
    true
  )
  assert.equal(isCancelledError(Object.assign(new Error('aborted'), { name: 'AbortError' })), true)
  assert.equal(
    isTimeoutError(Object.assign(new Error('slow'), { code: PluginErrorCode.TIMEOUT })),
    true
  )
  assert.equal(formatFileSize(1536), '1.5 KiB')

  const manifestCheck = validateRuntimePluginManifest({
    manifestVersion: 1,
    id: 'gallery-test',
    name: 'Gallery Test',
    version: '1.0.0',
    runtime: { entry: './dist/entry.js', style: './dist/style.css' },
    permissions: { gallery: true, fs: ['read'] }
  })
  assert.equal(manifestCheck.valid, true)

  assert.equal(kanoTailwindPreset.corePlugins.preflight, false)
  assert.equal(kanoTailwindPreset.theme.extend.colors['text-base']({}), 'var(--kano-text-base)')

  const [vitePlugin] = kanoPlugin()
  assert.throws(() => vitePlugin.resolveId('@renderer/private'), /禁止导入宿主私有模块/)

  // Validate checkPluginProject & packPluginDirectory
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'kano-sdk-pack-test-'))
  try {
    await mkdir(path.join(tempRoot, 'dist'), { recursive: true })
    await writeFile(
      path.join(tempRoot, 'package.json'),
      JSON.stringify({
        name: '@test/kano-plugin-sample',
        version: '1.0.0',
        keywords: ['kano-plugin'],
        peerDependencies: { vue: '^3.4.0' },
        files: ['plugin.json', 'dist']
      })
    )
    await writeFile(
      path.join(tempRoot, 'plugin.json'),
      JSON.stringify({
        manifestVersion: 1,
        id: 'sample',
        name: 'Sample',
        version: '1.0.0',
        keywords: ['kano-plugin'],
        engines: { pluginSdk: '^1.3.0' },
        runtime: { entry: './dist/entry.js' }
      })
    )
    await writeFile(path.join(tempRoot, 'dist', 'entry.js'), 'export default {}\n')
    await writeFile(path.join(tempRoot, 'dist', 'entry.js.map'), '{}\n')

    const checkRes = await checkPluginProject(tempRoot, { requireDist: true })
    assert.equal(checkRes.valid, true)

    const packed = await packPluginDirectory(tempRoot)
    assert.ok(packed.bytes > 0)
    // .map files should not bloat distribution tarball
    assert.equal(packed.files.includes('dist/entry.js.map'), false)
    const rawTar = gunzipSync(await (await import('node:fs/promises')).readFile(packed.outputPath))
    assert.ok(rawTar.toString('utf8').includes('package/plugin.json'))
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})
