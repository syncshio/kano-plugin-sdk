import { existsSync, readdirSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'

export const SUPPORTED_TEMPLATES = ['tool', 'app', 'model-market']

export function normalizePluginId(raw) {
  const cleaned = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/^@[^/]+\//, '')
    .replace(/^kano-plugin-/, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
  if (!cleaned || !/^[a-z0-9][a-z0-9-]*$/.test(cleaned)) {
    return 'my-kano-plugin'
  }
  return cleaned
}

function toDisplayName(pluginId) {
  return pluginId
    .split('-')
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ')
}

function buildCommonFiles({ pluginId, displayName, packageName, author, template }) {
  const hasUi = template !== 'model-market'
  const keywords =
    template === 'model-market'
      ? ['kano-plugin', 'model-market']
      : template === 'app'
        ? ['kano-plugin', 'app']
        : ['kano-plugin', 'tool']

  const pkg = {
    name: packageName,
    version: '0.1.0',
    description: `${displayName} plugin for Kano`,
    type: 'module',
    keywords,
    files: ['plugin.json', 'dist'],
    kano: {
      manifest: 'plugin.json'
    },
    scripts: {
      dev: 'kano-plugin dev',
      build: 'kano-plugin build',
      check: 'kano-plugin check',
      pack: 'kano-plugin pack',
      typecheck: hasUi ? 'vue-tsc --noEmit' : 'tsc --noEmit',
      test: 'vitest run'
    },
    peerDependencies: {
      vue: '^3.4.0'
    },
    devDependencies: {
      '@syncshio/kano-plugin-sdk': '^1.3.0',
      ...(hasUi
        ? {
            '@vitejs/plugin-vue': '^6.0.9',
            autoprefixer: '^10.4.19',
            postcss: '^8.4.39',
            tailwindcss: '^3.4.4',
            'vue-tsc': '^3.3.11'
          }
        : {}),
      typescript: '^5.9.3',
      vite: '^8.3.1',
      vitest: '^5.0.2',
      vue: '^3.5.42'
    },
    publishConfig: {
      access: 'public',
      registry: 'https://registry.npmjs.org/'
    }
  }

  const manifest = {
    $schema: './node_modules/@syncshio/kano-plugin-sdk/src/schemas/plugin-manifest.schema.json',
    manifestVersion: 1,
    id: pluginId,
    name: displayName,
    version: '0.1.0',
    description: `${displayName} plugin for Kano`,
    ...(author ? { author } : {}),
    engines: {
      kano: '^1.0.4',
      pluginSdk: '^1.3.0'
    },
    runtime: {
      entry: './dist/entry.js',
      ...(hasUi ? { style: './dist/style.css' } : {})
    },
    permissions:
      template === 'model-market'
        ? {
            network: ['https://api.example.com']
          }
        : template === 'app'
          ? {
              storage: true,
              fs: ['read'],
              http: true
            }
          : {
              storage: true
            },
    ...(template === 'tool'
      ? {
          settings: [
            {
              id: 'showWelcomeHint',
              label: '显示欢迎提示',
              description: '在工具页面顶部展示快速上手说明',
              type: 'boolean',
              default: true
            }
          ]
        }
      : {}),
    keywords
  }

  const files = new Map()
  files.set('package.json', JSON.stringify(pkg, null, 2) + '\n')
  files.set('plugin.json', JSON.stringify(manifest, null, 2) + '\n')
  files.set('.gitignore', ['node_modules', 'dist', '*.tgz', '*.log', '.DS_Store', ''].join('\n'))
  files.set(
    'vite.config.ts',
    hasUi
      ? [
          "import vue from '@vitejs/plugin-vue'",
          "import { defineConfig } from 'vite'",
          "import { kanoPlugin } from '@syncshio/kano-plugin-sdk/vite'",
          '',
          'export default defineConfig({',
          '  plugins: [vue(), kanoPlugin()]',
          '})',
          ''
        ].join('\n')
      : [
          "import { defineConfig } from 'vite'",
          "import { kanoPlugin } from '@syncshio/kano-plugin-sdk/vite'",
          '',
          'export default defineConfig({',
          '  plugins: [kanoPlugin()]',
          '})',
          ''
        ].join('\n')
  )
  files.set(
    'tsconfig.json',
    JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          module: 'ESNext',
          moduleResolution: 'Bundler',
          strict: true,
          skipLibCheck: true,
          resolveJsonModule: true,
          isolatedModules: true,
          noEmit: true,
          lib: ['ES2022', 'DOM', 'DOM.Iterable']
        },
        include: ['src/**/*.ts', ...(hasUi ? ['src/**/*.vue'] : [])]
      },
      null,
      2
    ) + '\n'
  )
  files.set(
    'vitest.config.ts',
    hasUi
      ? [
          "import vue from '@vitejs/plugin-vue'",
          "import { defineConfig } from 'vitest/config'",
          '',
          'export default defineConfig({',
          '  plugins: [vue()],',
          '  test: {',
          "    include: ['src/**/*.test.ts']",
          '  }',
          '})',
          ''
        ].join('\n')
      : [
          "import { defineConfig } from 'vitest/config'",
          '',
          'export default defineConfig({',
          '  test: {',
          "    include: ['src/**/*.test.ts']",
          '  }',
          '})',
          ''
        ].join('\n')
  )

  if (hasUi) {
    files.set(
      'tailwind.config.js',
      [
        "import { kanoTailwindPreset } from '@syncshio/kano-plugin-sdk/tailwind'",
        '',
        "/** @type {import('tailwindcss').Config} */",
        'export default {',
        '  presets: [kanoTailwindPreset],',
        '  content: {',
        '    relative: true,',
        "    files: ['./src/**/*.{ts,vue}']",
        '  }',
        '}',
        ''
      ].join('\n')
    )
    files.set('src/style.css', '@tailwind utilities;\n')
  }

  files.set(
    '.github/workflows/ci.yml',
    [
      'name: CI',
      'on:',
      '  push:',
      '    branches: [main]',
      '  pull_request:',
      'jobs:',
      '  verify:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - uses: actions/checkout@v4',
      '      - uses: actions/setup-node@v4',
      '        with:',
      '          node-version: 22',
      '          cache: npm',
      '      - run: npm ci',
      '      - run: npm run check',
      '      - run: npm run typecheck',
      '      - run: npm test',
      '      - run: npm run build',
      ''
    ].join('\n')
  )

  files.set(
    '.github/workflows/publish.yml',
    [
      'name: Publish Plugin',
      'on:',
      '  push:',
      '    tags:',
      "      - 'v*'",
      'permissions:',
      '  contents: read',
      '  id-token: write',
      'jobs:',
      '  publish:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - uses: actions/checkout@v4',
      '      - uses: actions/setup-node@v4',
      '        with:',
      '          node-version: 22',
      "          registry-url: 'https://registry.npmjs.org'",
      '          cache: npm',
      '      - run: npm ci',
      '      - run: npm run check',
      '      - run: npm test',
      '      - run: npm run build',
      '      - run: npm publish --provenance --access public',
      '        env:',
      '          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}',
      ''
    ].join('\n')
  )

  files.set(
    'AGENTS.md',
    [
      `# ${displayName} (${pluginId}) 开发约定`,
      '',
      '- 本项目为 Kano 插件，仅依赖公开的 `@syncshio/kano-plugin-sdk`（及其 `/host`、`/vite`、`/tailwind`、`/testing` 子路径）。',
      '- `package.json` 不得声明运行时 `dependencies` 或 `optionalDependencies`；`peerDependencies` 仅可声明 `vue`。需要打包的纯前端工具库请放入 `devDependencies`。',
      '- UI 优先复用 `@syncshio/kano-plugin-sdk/host` 的共享组件（如 `PageShell`、`Button`、`FormField`、`DataList`、`EmptyState`）以及 `@syncshio/kano-plugin-sdk/tailwind` 主题变量，避免硬编码亮/暗色值。',
      '- 调用受权限保护的宿主能力时，同步在 `plugin.json` 的 `permissions` 中最小化声明所需权限，并使用 `isPluginPermissionError` 等错误守卫处理受限场景。',
      '- 发布新版本前同步更新 `package.json` 与 `plugin.json` 的 `version`，并运行 `npm run check && npm test && npm run build`。',
      ''
    ].join('\n')
  )

  files.set(
    'README.md',
    [
      `# ${displayName}`,
      '',
      `基于 \`@syncshio/kano-plugin-sdk\` 开发的 Kano 插件（模板：\`${template}\`）。`,
      '',
      '## 本地热更新开发',
      '',
      '1. 安装依赖：',
      '   ```bash',
      '   npm install',
      '   ```',
      '2. 打开 Kano 客户端，在 **设置 → 桌面客户端** 中开启 **插件开发者模式**。',
      '3. 启动本地开发服务器（自动握手挂载至 Kano 客户端并支持热重载）：',
      '   ```bash',
      '   npm run dev',
      '   ```',
      '',
      '## 常用命令',
      '',
      '```bash',
      'npm run check      # 校验 plugin.json 与 package.json 合规性',
      'npm run typecheck  # 类型检查',
      'npm test           # 运行单元测试',
      'npm run build      # 构建生产产物至 dist/',
      'npm run pack       # 生成本地可导入测试包 (.tgz)',
      '```',
      ''
    ].join('\n')
  )

  return files
}

function addToolTemplateFiles(files, { pluginId, displayName }) {
  files.set(
    'src/ToolPage.vue',
    [
      '<script setup lang="ts">',
      "import { ref } from 'vue'",
      "import { usePluginSettings, type PluginApi } from '@syncshio/kano-plugin-sdk'",
      "import { Button, EmptyState, KanoBadge, PageShell } from '@syncshio/kano-plugin-sdk/host'",
      '',
      'const props = defineProps<{ api: PluginApi }>()',
      'const { settings } = usePluginSettings(props.api, { showWelcomeHint: true })',
      'const counter = ref(0)',
      '',
      'function increment() {',
      '  counter.value += 1',
      '  props.api.ui.toast.info(`已执行 ${counter.value} 次操作`)',
      '}',
      '</script>',
      '',
      '<template>',
      `  <PageShell title="${displayName}" max-width="standard">`,
      '    <template #actions>',
      `      <KanoBadge label="${pluginId}" tone="info" />`,
      '    </template>',
      '',
      '    <div class="space-y-4">',
      '      <p v-if="settings.showWelcomeHint" class="rounded-lg border border-border-light bg-surface-subtle px-4 py-3 text-sm text-text-secondary">',
      '        修改 src/ToolPage.vue 保存后，Kano 客户端会通过 Vite HMR 即时热更新当前界面。',
      '      </p>',
      '',
      '      <EmptyState icon="i-lucide-sparkles" title="准备就绪" description="点击下方按钮验证宿主通知与组件交互">',
      '        <Button :label="`触发测试 (${counter})`" icon="i-lucide-play" @click="increment" />',
      '      </EmptyState>',
      '    </div>',
      '  </PageShell>',
      '</template>',
      ''
    ].join('\n')
  )

  files.set(
    'src/entry.ts',
    [
      "import './style.css'",
      "import { h } from 'vue'",
      "import { definePlugin } from '@syncshio/kano-plugin-sdk'",
      "import ToolPage from './ToolPage.vue'",
      '',
      'export default definePlugin({',
      '  activate(api) {',
      '    api.contribute.page({',
      `      id: '${pluginId}-home',`,
      `      label: '${displayName}',`,
      "      icon: 'i-lucide-blocks',",
      "      entry: 'sidebar',",
      '      component: () => h(ToolPage, { api })',
      '    })',
      '  }',
      '})',
      ''
    ].join('\n')
  )

  files.set(
    'src/ToolPage.test.ts',
    [
      "import { afterEach, expect, it } from 'vitest'",
      'import {',
      '  button,',
      '  cleanupMountedPluginComponents,',
      '  click,',
      '  createMockPluginApi,',
      '  mountPluginComponent',
      "} from '@syncshio/kano-plugin-sdk/testing'",
      "import ToolPage from './ToolPage.vue'",
      '',
      'afterEach(() => cleanupMountedPluginComponents())',
      '',
      "it('renders tool page and triggers toast notification', async () => {",
      `  const mock = createMockPluginApi({ pluginId: '${pluginId}' })`,
      '  const { root } = mountPluginComponent(ToolPage, { api: mock.api })',
      `  expect(root.content).toContain('${displayName}')`,
      "  await click(button(root, '触发测试 (0)'))",
      '  expect(mock.toasts).toHaveLength(1)',
      "  expect(mock.toasts[0]?.title).toBe('已执行 1 次操作')",
      '})',
      ''
    ].join('\n')
  )
}

function addAppTemplateFiles(files, { pluginId, displayName }) {
  files.set(
    'src/launch.ts',
    [
      "import type { PluginLaunchProvider } from '@syncshio/kano-plugin-sdk'",
      '',
      'export const launchProvider: PluginLaunchProvider = {',
      '  params: [',
      '    {',
      "      id: 'port',",
      "      label: '监听端口',",
      "      type: 'number',",
      '      default: 8090,',
      '      min: 1024,',
      '      max: 65535',
      '    }',
      '  ],',
      '  entry: {',
      "    type: 'python',",
      "    script: 'main.py'",
      '  },',
      '  buildArgs(params) {',
      '    const port = Number(params.port ?? 8090)',
      "    return ['--port', String(port)]",
      '  }',
      '}',
      ''
    ].join('\n')
  )

  files.set(
    'src/WorkspaceTab.vue',
    [
      '<script setup lang="ts">',
      "import type { AppInstance, AppPluginApi } from '@syncshio/kano-plugin-sdk'",
      "import { Button, DataList, DataRow, PageShell } from '@syncshio/kano-plugin-sdk/host'",
      '',
      'const props = defineProps<{ app: AppInstance; api: AppPluginApi }>()',
      '</script>',
      '',
      '<template>',
      `  <PageShell :title="props.app.name || '${displayName}'" max-width="prose">`,
      '    <DataList aria-label="实例概览">',
      '      <DataRow always-show-actions>',
      '        <h2 class="text-sm font-medium text-text-base">应用目录</h2>',
      '        <p class="font-mono text-xs text-text-secondary">{{ props.app.path }}</p>',
      '        <template #actions>',
      '          <Button',
      '            size="small"',
      '            severity="secondary"',
      '            label="启动配置"',
      '            @click="props.api.app.switchTab(\'settings\')"',
      '          />',
      '        </template>',
      '      </DataRow>',
      '    </DataList>',
      '  </PageShell>',
      '</template>',
      ''
    ].join('\n')
  )

  files.set(
    'src/entry.ts',
    [
      "import './style.css'",
      "import { definePlugin } from '@syncshio/kano-plugin-sdk'",
      "import { launchProvider } from './launch'",
      "import WorkspaceTab from './WorkspaceTab.vue'",
      '',
      'export default definePlugin({',
      '  app: {',
      "    icon: 'i-lucide-cpu',",
      "    color: '#4A6CF7',",
      "    identifiers: [{ type: 'file', pattern: 'main.py', weight: 20 }],",
      '    webview: {',
      "      urlTemplate: 'http://127.0.0.1:{port}',",
      '      defaultPort: 8090,',
      "      portParamId: 'port',",
      '      autoOpen: false',
      '    },',
      '    launchProvider,',
      '    tabs: [',
      '      {',
      `        id: '${pluginId}-overview',`,
      "        label: '扩展面板',",
      "        icon: 'i-lucide-layout-dashboard',",
      '        order: 20,',
      '        component: WorkspaceTab',
      '      }',
      '    ]',
      '  }',
      '})',
      ''
    ].join('\n')
  )

  files.set(
    'src/WorkspaceTab.test.ts',
    [
      "import { afterEach, expect, it } from 'vitest'",
      'import {',
      '  cleanupMountedPluginComponents,',
      '  createMockAppPluginApi,',
      '  mountPluginComponent',
      "} from '@syncshio/kano-plugin-sdk/testing'",
      "import WorkspaceTab from './WorkspaceTab.vue'",
      '',
      'afterEach(() => cleanupMountedPluginComponents())',
      '',
      "it('renders bound app directory inside workspace tab', () => {",
      `  const { api, app } = createMockAppPluginApi({ pluginId: '${pluginId}', name: '${displayName}', path: '/apps/demo' })`,
      '  const { root } = mountPluginComponent(WorkspaceTab, { app, api })',
      "  expect(root.content).toContain('/apps/demo')",
      '})',
      ''
    ].join('\n')
  )
}

function addModelMarketTemplateFiles(files, { pluginId, displayName }) {
  files.set(
    'src/provider.ts',
    [
      'import type {',
      '  MarketModelItem,',
      '  MarketModelSummary,',
      '  ModelMarketPage,',
      '  ModelMarketProvider',
      "} from '@syncshio/kano-plugin-sdk'",
      '',
      "const API_ORIGIN = 'https://api.example.com'",
      '',
      'const sampleSummary: MarketModelSummary = {',
      "  id: 'demo-checkpoint-v1',",
      `  name: '${displayName} 示例模型',`,
      "  author: 'community',",
      "  type: 'checkpoint',",
      "  baseModel: 'Flux.1 D',",
      "  tags: ['demo', 'safetensors'],",
      '  thumbnails: [],',
      '  downloadCount: 42,',
      '  rating: 5,',
      "  updatedAt: '2026-11-28T00:00:00Z',",
      "  pageUrl: 'https://api.example.com/models/demo-checkpoint-v1'",
      '}',
      '',
      'export const marketProvider: ModelMarketProvider = {',
      `  id: '${pluginId}',`,
      `  name: '${displayName}',`,
      "  homepage: 'https://api.example.com',",
      '  apiOrigins: [API_ORIGIN],',
      '  capabilities: {',
      "    types: ['checkpoint', 'lora'],",
      "    baseModels: ['Flux.1 D', 'SDXL 1.0'],",
      "    searchBy: ['name', 'author', 'tag'],",
      "    sorts: [{ label: '热门下载', value: 'downloads' }]",
      '  },',
      '  async search(query): Promise<ModelMarketPage> {',
      "    const q = (query.search ?? '').trim().toLowerCase()",
      '    const items = !q || sampleSummary.name.toLowerCase().includes(q) ? [sampleSummary] : []',
      '    return { items, total: items.length }',
      '  },',
      '  async getDetail(modelId): Promise<MarketModelItem> {',
      '    return {',
      '      ...sampleSummary,',
      '      id: modelId,',
      "      description: '示例模型详情数据，可替换为 context.http.getJson 真实接口请求。',",
      "      createdAt: '2026-11-28T00:00:00Z',",
      '      versions: [',
      '        {',
      "          id: 'v1',",
      "          name: 'v1.0',",
      "          baseModel: 'Flux.1 D',",
      "          createdAt: '2026-11-28T00:00:00Z',",
      '          files: [',
      '            {',
      "              id: 'file-1',",
      "              name: 'demo-model.safetensors',",
      "              format: 'SafeTensor',",
      '              size: 1024 * 1024,',
      '              primary: true',
      '            }',
      '          ]',
      '        }',
      '      ]',
      '    }',
      '  },',
      '  async resolveDownload(_selection, context) {',
      '    const url = await context.http.resolveDownload(',
      '      `${API_ORIGIN}/models/demo-model.safetensors`',
      '    )',
      "    return { url, filename: 'demo-model.safetensors', size: 1024 * 1024 }",
      '  }',
      '}',
      ''
    ].join('\n')
  )

  files.set(
    'src/entry.ts',
    [
      "import { definePlugin } from '@syncshio/kano-plugin-sdk'",
      "import { marketProvider } from './provider'",
      '',
      'export default definePlugin({',
      '  modelMarkets: [marketProvider]',
      '})',
      ''
    ].join('\n')
  )

  files.set(
    'src/provider.test.ts',
    [
      "import { expect, it } from 'vitest'",
      "import { createMockPluginApi } from '@syncshio/kano-plugin-sdk/testing'",
      "import { marketProvider } from './provider'",
      '',
      "it('searches and resolves model details', async () => {",
      `  const { api } = createMockPluginApi({ pluginId: '${pluginId}' })`,
      '  const ctx = {',
      '    api,',
      '    signal: new AbortController().signal,',
      '    http: {',
      '      getJson: async () => ({}),',
      '      resolveDownload: async (url: string) => url',
      '    }',
      '  }',
      '  const result = await marketProvider.search(',
      "    { search: '', searchBy: 'name', types: [], baseModels: [], sort: 'downloads', period: 'all', limit: 20 },",
      '    ctx',
      '  )',
      '  expect(result.items).toHaveLength(1)',
      "  const detail = await marketProvider.getDetail('demo-checkpoint-v1', ctx)",
      "  expect(detail.versions[0]?.files[0]?.name).toBe('demo-model.safetensors')",
      '})',
      ''
    ].join('\n')
  )
}

export async function scaffoldPluginProject(options) {
  const targetDir = resolve(options.targetDir)
  const template = options.template ?? 'tool'
  if (!SUPPORTED_TEMPLATES.includes(template)) {
    throw new Error(`不支持的模板类型 "${template}"，可选值: ${SUPPORTED_TEMPLATES.join(', ')}`)
  }

  if (existsSync(targetDir) && !options.force) {
    const existing = readdirSync(targetDir)
    if (existing.length > 0) {
      throw new Error(`目标目录非空: ${targetDir}（如需覆盖请传入 --force）`)
    }
  }

  const pluginId = normalizePluginId(options.id ?? basename(targetDir))
  const displayName = (options.name ?? '').trim() || toDisplayName(pluginId)
  const packageName = (options.packageName ?? '').trim() || `kano-plugin-${pluginId}`
  const author = (options.author ?? '').trim()

  const files = buildCommonFiles({
    pluginId,
    displayName,
    packageName,
    author,
    template
  })

  if (template === 'tool') {
    addToolTemplateFiles(files, { pluginId, displayName })
  } else if (template === 'app') {
    addAppTemplateFiles(files, { pluginId, displayName })
  } else {
    addModelMarketTemplateFiles(files, { pluginId, displayName })
  }

  for (const [relPath, content] of files) {
    const fullPath = join(targetDir, relPath)
    await mkdir(dirname(fullPath), { recursive: true })
    await writeFile(fullPath, content, 'utf8')
  }

  return {
    targetDir,
    template,
    pluginId,
    displayName,
    packageName,
    files: [...files.keys()].sort()
  }
}
