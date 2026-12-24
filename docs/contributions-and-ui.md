# 贡献点、UI 插槽与跨插件服务

Kano 插件通过 `definePlugin()` 声明静态贡献，也可在 `activate(api)` 中调用 `api.contribute.*` 动态注册与撤销贡献。静态声明与动态注册共享同一套生命周期，插件停用时由宿主统一清理。

## `definePlugin()` 顶层结构

```ts
import { definePlugin } from '@syncshio/kano-plugin-sdk'

export default definePlugin({
  // 全局贡献（不要求插件绑定特定应用）
  pages: [...],
  slots: [...],
  commands: [...],
  drops: [...],
  recipes: [...],
  modelMarkets: [...],
  launchParticipants: [...],

  // 应用支持贡献（为某类桌面/AI 应用提供完整托管支持）
  app: {
    icon: 'i-lucide-cpu',
    color: '#3b82f6',
    tabs: [...],
    actions: [...],
    identifiers: [...],
    webview: { ... },
    python: { ... },
    launchProvider: { ... },
    modelProvider: { ... },
    versionProvider: { ... },
    extensionProvider: { ... },
    extensionMarketProvider: { ... }
  },

  activate(api) { ... },
  deactivate() { ... }
})
```

> 插件 ID 统一来源于 `plugin.json`，`definePlugin()` 中不填写 `id`。

---

## 工作区页签（`app.tabs` / `api.contribute.tab`）

向应用工作区添加自定义 Vue 页签。

```ts
import type { PluginWorkspaceTab } from '@syncshio/kano-plugin-sdk'
import GalleryTab from './GalleryTab.vue'

const tab: PluginWorkspaceTab = {
  id: 'gallery',
  label: '输出图库',
  icon: 'i-lucide-image',
  order: 20,
  component: GalleryTab,
  keepAlive: true,
  // 省略 filter 时默认仅显示在本插件拥有的应用中
  filter: { pluginIds: ['my-app-plugin'] },
  visibleWhen: (app) => app.status !== 'error'
}
```

### 关键行为

- **组件 Props**：宿主自动传入 `app`（本插件归属应用为完整 `AppInstance`，跨插件应用为脱敏后的 `PublicAppInstance`）以及绑定当前实例的 `api: AppPluginApi`。
- **缓存控制**：默认保留页签组件实例；显式设置 `keepAlive: false` 可在离开页签时卸载组件。
- **页签切换规则**：
  - 在绑定应用内调用 `api.app.switchTab(id)`，跨应用调用 `api.apps.openTab(appId, id)`。
  - 打开宿主内置页签时传入完整内置 ID（如 `settings`、`webview`）。
  - 打开本插件贡献的页签时可直接传局部 `id`（跨应用工作区中同样有效）；需精确指定或避免与内置页签同名冲突时，使用 `插件ID:局部ID`。

---

## 独立页面（`pages` / `api.contribute.page`）

适合无需绑定应用实例的工具类或全局视图插件。

```ts
export default definePlugin({
  pages: [
    {
      id: 'library',
      label: '提示词库',
      icon: 'i-lucide-book-open',
      entry: 'tools', // 'sidebar'（应用侧边栏一级入口）或 'tools'（顶栏全局 ☰ 扩展工具区）
      component: PromptLibrary
    }
  ]
})
```

- **ID 约束**：局部 `id` **禁止包含 `/` 和 `:`**。
- **组件 Props**：独立页面接收贡献插件的根 `api: PluginApi`。
- **导航与搜索**：独立页面自动接入命令面板搜索；代码中可通过 `await api.ui.openPage('library')`（局部 ID）或 `await api.ui.openPage('other-plugin:page-id')`（完整 ID）跳转。

---

## UI 插槽（`slots` / `api.contribute.slot`）

插件可将 Vue 组件嵌入宿主的 7 个固定扩展插槽：

| `PluginUiSlotId`              | 页面位置               | 传入 `api` 类型                                           | 渲染行为说明                                                                                   |
| ----------------------------- | ---------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `titlebar:status`             | 顶栏右侧状态区         | 位于应用工作区时为 `AppPluginApi`，其余页面为 `PluginApi` | 紧凑模式渲染，适合状态徽标与轻浮层                                                             |
| `home:sections`               | 主页区块               | 根 `PluginApi`                                            | 声明 `label` 时宿主自动包裹带标题区块；省略 `label` 时直接渲染组件，便于组件在无数据时自行隐藏 |
| `app:overview:header-actions` | 应用概览页头操作区     | `AppPluginApi`                                            | 紧凑模式，适合放置页头动作按钮                                                                 |
| `app:overview:sections`       | 应用概览主体区块       | `AppPluginApi`                                            | 宿主包裹区块容器，声明 `label` 时显示区块标题                                                  |
| `app:models:settings`         | 模型库分类工具栏设置区 | `AppPluginApi`                                            | 紧凑模式，组件可触发 `@changed` 事件通知列表刷新                                               |
| `app:maintenance`             | 应用扩展与版本维护区   | `AppPluginApi`                                            | 紧凑模式，放置维护操作入口                                                                     |
| `workbench:panel`             | 应用工作台右侧面板     | `AppPluginApi`                                            | 标准面板容器，用于工作台辅助面板                                                               |

### 插槽示例与异常兜底

```ts
api.contribute.slot({
  id: 'status-card',
  slot: 'app:overview:sections',
  label: '队列状态',
  icon: 'i-lucide-activity',
  order: 10,
  component: QueueStatusCard,
  visibleWhen: ({ app }) => app?.pluginId === api.meta.getPluginId()
})
```

- 宿主会为每个插槽组件提供独立错误边界与重试入口，单个插槽异常不会影响宿主主界面。
- 除 `api` 外，有应用上下文的插槽同时传入 `app` prop；组件可按需触发 `emit('changed')` 通知宿主刷新关联视图。

---

## 应用动作与命令面板

### 应用动作（`app.actions` / `api.contribute.action`）

为应用添加快捷操作或右键菜单项。`placements` 默认仅显示在概览快速操作区（`['quick-action']`），支持组合 `'quick-action'`、`'context-menu'`（侧栏应用右键菜单）和 `'header'`（概览页头）。

```ts
// 1. 声明式跳转（kind: 'tab' | 'folder' | 'url'）
api.contribute.action({
  id: 'open-outputs',
  label: '打开输出目录',
  icon: 'i-lucide-folder-open',
  placements: ['quick-action', 'context-menu'],
  kind: 'folder',
  target: 'output' // 相对应用目录解析；需声明 permissions.shell: ["showItemInFolder"]
})

// 2. 自定义动作（run 回调）
api.contribute.action({
  id: 'inspect-status',
  label: '查看运行状态',
  icon: 'i-lucide-activity',
  placements: ['header'],
  filter: (app) => app.status === 'running',
  run: (_app, appApi) => {
    appApi.ui.toast.info(`当前状态：${appApi.app.getRuntime().status}`)
  }
})
```

> `kind: 'url'` 需声明 `permissions.shell` 包含 `'openExternal'`；`kind: 'folder'` 需包含 `'showItemInFolder'`。省略 `filter` 时默认仅匹配当前插件拥有的应用。

### 命令面板指令（`commands` / `api.contribute.command`）

```ts
api.contribute.command({
  id: 'show-count',
  label: '查看已登记应用数量',
  icon: 'i-lucide-list',
  keywords: ['apps', 'count'],
  shortcut: 'Ctrl+Shift+K',
  run: (api) => {
    api.ui.toast.info(`当前共有 ${api.apps.list().length} 个应用`)
  }
})
```

---

## 文件与文本拖入处理（`drops` / `api.contribute.drop`）

插件可在当前应用工作区（`scope: 'app'`）或整个宿主窗口（`scope: 'window'`）处理文件或文本拖入，并可返回 `DropPreview` 让宿主展示自定义预览弹窗。

```ts
import WorkflowPreview from './WorkflowPreview.vue'

export default definePlugin({
  drops: [
    {
      id: 'import-workflow',
      label: '导入工作流',
      scope: 'app',
      accept: {
        extensions: ['.json', '.png'],
        mimeTypes: ['application/json', 'image/png']
      },
      matches(payload) {
        return payload.files.length === 1
      },
      async handle(payload, api) {
        const file = payload.files[0]
        return {
          title: `预览：${file.name}`,
          maximizable: true,
          component: WorkflowPreview,
          props: { file, app: payload.app, api }
        }
      }
    }
  ]
})
```

### 匹配与冲突规则

- `payload.files` 始终是浏览器原生 `File` 对象（在远程执行服务器工作区下亦同）。
- `accept.extensions` **必须包含前导点**（如 `'.png'`），大小写不敏感，且要求拖入的全部文件均匹配；`accept.mimeTypes` 匹配精确 MIME（文本拖入可用 `'text/plain'`、`'text/uri-list'`）。
- **优先级**：当前应用的 `scope: 'app'` 处理器优先于 `scope: 'window'`；同级别存在多个匹配处理器时，由用户选择执行哪一个，不会重复触发。
- **保留原生拖放**：WebUI、iframe、输入控件以及设置了 `data-kano-drop="native"` 属性的 DOM 区域会保留原生拖放行为。

---

## 跨插件服务与内置契约

使用 `defineService<T>(id)` 创建强类型服务令牌，并通过 `api.services` 在同一工作区内发布与消费，实现插件间松耦合协作。

```ts
import { defineService } from '@syncshio/kano-plugin-sdk'

export interface PromptService {
  search(keyword: string): Promise<string[]>
}

export const PromptStore = defineService<PromptService>('my-plugin:prompt-store')
```

### 服务注册与消费

- `api.services.provide(token, implementation)` — 发布当前插件的服务实现，停用时自动注销。
- `api.services.consume(token)` — 获取首个可用提供方（无提供方时返回 `undefined`）。
- `api.services.list(token)` — 按注册顺序获取全部提供方列表。
- `api.services.watch(token, onChange)` — 立即回调当前提供方列表，并在提供方增减时再次通知（在 Vue 组件作用域内调用时随卸载自动释放）。

### SDK 内置服务令牌

#### 1. `LlmEndpoints`（`'kano:llm-endpoints'`）

用于在推理服务端插件与客户端插件之间共享当前工作区上运行的 OpenAI 兼容推理端点。

```ts
import { LlmEndpoints, type InferenceEndpoint, type PluginApi } from '@syncshio/kano-plugin-sdk'

function getRunningEndpoints(api: PluginApi): InferenceEndpoint[] {
  return api.services
    .list(LlmEndpoints)
    .flatMap((service) => service.list().filter((ep) => ep.status === 'running'))
}
```

`InferenceEndpointsService` 包含 `providerId`、`list(): readonly InferenceEndpoint[]` 与可选的 `getApiKey?(endpointId)`。

#### 2. `SharedModelDirectories`（`'kano:shared-model-directories'`）

用于应用插件向其他插件共享模型目录列表：

```ts
interface SharedModelDirectoriesService {
  list(): readonly {
    appId: string
    name: string
    path: string
    layout: 'sd-webui' | 'comfyui'
  }[]
}
```

#### 3. `OutputGallery`（`'kano:output-gallery'`）与 `connectOutputGallery()`

共享输出图库服务契约。应用插件在 `activate(api)` 中调用 `connectOutputGallery()` 即可接入共享图库，并自动适配图库服务的启用、停用与更新：

```ts
import { connectOutputGallery, definePlugin } from '@syncshio/kano-plugin-sdk'

export default definePlugin({
  activate(api) {
    connectOutputGallery(api, (getApp, pluginApi) => ({
      root: pluginApi.launch.resolvePath(getApp().path, 'output'),
      appId: getApp().id,
      appName: getApp().name,
      pluginId: pluginApi.meta.getPluginId(),
      describe(metadata) {
        return {
          sourceFormat: 'other',
          rawMetadata: metadata
        }
      },
      openModelMarket(query) {
        return pluginApi.models.openMarket(query, getApp().id)
      }
    }))
  }
})
```

已消费 `OutputGallery` 的插件也可以调用 `openFile(target: GalleryOpenTarget)`（`{ path, appId?, pluginId?, rootPath? }`）在共享图库中精确定位并预览指定输出文件。

#### 4. `GitMirror`（`'kano:git-mirror'`）

传输层 Git 镜像服务契约（类似 `git url.<base>.insteadOf` 语义）。插件通过 `api.services.provide(GitMirror, impl)` 注册后，宿主会在应用/整合包安装、应用扩展（如 ComfyUI 自定义节点）下载、从 Git 克隆导入、插件 `api.git` 调用以及仓库拉取更新时自动查询该服务：

- `resolveGitUrl(url, context?)`：返回 `{ mirrorUrl, canonicalUrl, label?, fallbackToOrigin? }` 或 `null`；宿主与后端使用 `mirrorUrl` 执行实际网络传输，同时保持本地 `.git/config` 中的 `origin` 为原始上游地址 `canonicalUrl`。
- `resolveRawUrl?(url, context?)`：可选，用于改写扩展市场清单等原始文件地址（如 `raw.githubusercontent.com`）。
- `getStatus?()` / `openSettings?()`：可选，用于在设置页与安装详情页展示当前镜像摘要并打开镜像配置抽屉。
