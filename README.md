# Kano Plugin SDK

`@syncshio/kano-plugin-sdk` 是 Kano 的官方插件开发工具包，当前版本 **1.1.0**（清单格式 `manifestVersion: 1`）。

本包仅提供面向插件开发者的公开 TypeScript 契约、运行时工具函数、宿主共享组件类型声明、插件清单 JSON Schema 与版本兼容性校验工具，可独立用于第三方插件的开发、类型检查与构建。

## 导出入口

| 导入路径                                                        | 内容                                                                                                  | 说明                                                    |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `@syncshio/kano-plugin-sdk`                                     | 全部 TypeScript 类型、`definePlugin()`、`defineService()`、内置服务令牌、参数工具、清单与引擎校验函数 | 可随插件打包或仅作类型导入                              |
| `@syncshio/kano-plugin-sdk/host`                                | 38 个宿主共享 Vue 组件与 8 个纯工具函数                                                               | **必须在构建配置中标记为 external**，由 Kano 运行时提供 |
| `@syncshio/kano-plugin-sdk/schemas/plugin-manifest.schema.json` | `plugin.json` JSON Schema（Draft 2020-12）                                                            | 用于编辑器补全、CI 校验或自定义脚本                     |
| `@syncshio/kano-plugin-sdk/package.json`                        | SDK 包元数据                                                                                          | 可用于读取 SDK 版本信息                                 |

## 核心能力

- **声明式与动态插件贡献**：通过 `definePlugin()` 或 `api.contribute` 注册应用页签、独立页面、7 处宿主 UI 插槽、命令面板指令、应用动作、全局/应用内文件拖入处理器、安装配方与启动管道参与者。
- **语义化插件能力门面**：通过 `api.fs`、`api.http`（含流式 HTTP、表单上传与 WebSocket）、`api.git`、`api.python`、`api.system`、`api.storage`、`api.shell`、`api.downloads`、`api.tasks` 等公开门面访问运行环境能力，权限均在 `plugin.json` 中显式声明。
- **完整应用支持契约**：支持声明式参数编译框架（`LaunchProvider`）、4 种启动入口（Python / Node / Binary / Shell）、启动预检与诊断动作、多种版本管理模式（Git / Binary Release / npm）、本地模型库、扩展管理与安装/整合包配方。
- **跨插件服务与模型市场**：通过 `defineService<T>()` 类型化服务令牌（内置 `LlmEndpoints`、`SharedModelDirectories`、`OutputGallery`）实现插件间解耦协作，并支持独立贡献全局 `ModelMarketProvider`。
- **与宿主一致的界面体验**：通过 `@syncshio/kano-plugin-sdk/host` 直接复用宿主提供的布局容器、列表、抽屉、弹窗、表单控件与纯工具函数。

## 安装

```bash
npm install -D @syncshio/kano-plugin-sdk vue
```

> 插件的第三方运行时依赖需由作者预先打包进分发产物；`vue` 与 `@syncshio/kano-plugin-sdk/host` 由 Kano 在运行时提供，不应打包进插件产物，也不应在插件 `package.json` 的 `dependencies` 中声明运行时依赖。

## 快速开始

一个最小可运行的 Kano 插件包含 `package.json`、`plugin.json` 和构建后的 ESM 入口文件。

### 1. 编写插件清单 `plugin.json`

```json
{
  "$schema": "./node_modules/@syncshio/kano-plugin-sdk/src/schemas/plugin-manifest.schema.json",
  "manifestVersion": 1,
  "id": "my-plugin",
  "name": "示例插件",
  "version": "1.0.0",
  "description": "向 Kano 扩展工具菜单添加一个独立页面与命令",
  "author": "your-name",
  "keywords": ["kano-plugin"],
  "engines": {
    "kano": "^1.0.3",
    "pluginSdk": "^1.1.0"
  },
  "runtime": {
    "entry": "./dist/entry.js",
    "style": "./dist/style.css"
  },
  "permissions": {
    "storage": true
  },
  "settings": [
    {
      "id": "greeting",
      "label": "默认问候语",
      "type": "string",
      "default": "Hello from Kano!"
    }
  ]
}
```

### 2. 编写入口 `src/entry.ts`

```ts
import { definePlugin } from '@syncshio/kano-plugin-sdk'
import DemoPage from './DemoPage.vue'

export default definePlugin({
  pages: [
    {
      id: 'home',
      label: '示例工具',
      icon: 'i-lucide-sparkles',
      entry: 'tools',
      component: DemoPage
    }
  ],
  commands: [
    {
      id: 'say-hello',
      label: '发送示例通知',
      icon: 'i-lucide-bell',
      async run(api) {
        const greeting = await api.settings.get<string>('greeting')
        api.ui.toast.success(greeting)
      }
    }
  ],
  activate(api) {
    api.logger.info('插件已激活', api.meta.getPluginVersion())

    const timer = setInterval(() => {
      api.logger.debug('heartbeat')
    }, 60_000)

    api.onDispose(() => clearInterval(timer))
  }
})
```

> 插件 ID 统一来源于 `plugin.json`，`definePlugin()` 中无需重复填写 `id`。

### 3. 编写 Vue 组件 `src/DemoPage.vue`

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { PluginApi } from '@syncshio/kano-plugin-sdk'
import { Button, PageHeader, PageShell } from '@syncshio/kano-plugin-sdk/host'

const props = defineProps<{ api: PluginApi }>()
const greeting = ref('')

onMounted(async () => {
  greeting.value = await props.api.settings.get<string>('greeting')
})

function notify() {
  props.api.ui.toast.info(greeting.value || 'Hello!')
}
</script>

<template>
  <PageShell>
    <PageHeader title="示例工具" />
    <Button label="触发提示" icon="i-lucide-sparkles" @click="notify" />
  </PageShell>
</template>
```

### 4. 使用 Vite 构建

```js
// vite.config.mjs
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  define: {
    'process.env.NODE_ENV': '"production"'
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: 'src/entry.ts',
      formats: ['es'],
      fileName: () => 'entry.js'
    },
    rollupOptions: {
      external: ['vue', '@syncshio/kano-plugin-sdk/host'],
      output: {
        assetFileNames: (info) =>
          info.names?.some((name) => name.endsWith('.css')) ? 'style.css' : '[name][extname]'
      }
    }
  }
})
```

构建完成后，可通过 Kano 客户端中的本地开发目录插件入口加载包含 `package.json`、`plugin.json` 与 `dist/` 的目录进行调试；打包与分发说明见 [构建、调试与发布规范](docs/packaging-and-publishing.md)。

## 文档导航

| 文档                                                        | 内容说明                                                                                |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [清单、权限与版本兼容](docs/manifest-and-permissions.md)    | `plugin.json` 字段规范、权限能力表与方法映射、插件设置声明、Schema 校验与版本范围工具   |
| [运行时 API 与生命周期](docs/plugin-api.md)                 | `PluginApi` / `AppPluginApi` 全部公开命名空间、`onDispose` 回收机制与访问边界           |
| [贡献点、UI 插槽与跨插件服务](docs/contributions-and-ui.md) | 页签、独立页面、7 大 UI 插槽、应用动作、命令、拖入处理及 `defineService` / 内置服务契约 |
| [应用启动、参数编译与启动管道](docs/launch-and-params.md)   | 应用识别与导入、4 种启动入口、声明式参数编译框架、预检诊断与有序启动参与者              |
| [Provider 契约与安装配方](docs/providers-and-recipes.md)    | Git / Binary / npm 版本管理、本地模型库、扩展管理、全局模型市场与 `InstallRecipe`       |
| [宿主共享组件与工具函数](docs/host-components.md)           | `@syncshio/kano-plugin-sdk/host` 全部 38 个共享组件与 8 个纯工具函数参考                |
| [构建、调试与发布规范](docs/packaging-and-publishing.md)    | 包结构要求、Vite 构建配置、相对资源引用、本地调试与 npm 发布规范                        |

## 本仓库开发与构建

如果你正在贡献或本地构建 `@syncshio/kano-plugin-sdk` 本身（需要 Node.js 22+）：

```bash
npm ci
npm run build
npm run typecheck
```

`npm run build` 会生成 TypeScript 声明文件（`.d.ts`）并将 `src/index.ts` 与 `src/host.ts` 构建为 ESM 产物输出至 `dist/`。
