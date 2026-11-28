# Kano Plugin SDK

`@syncshio/kano-plugin-sdk` 是 Kano 的官方插件开发工具包，当前版本 **1.3.0**（清单格式 `manifestVersion: 1`）。

本包统一提供面向第三方与官方插件开发者的公开 TypeScript 契约、响应式 Vue Composables、结构化错误守卫、Vite 构建与热更新插件、Tailwind 主题预设、Vitest 无头组件测试底座，以及 `kano-plugin` 命令行工具。

## 导出入口与 CLI

| 导入路径 / 命令                                                 | 内容                                                                                                                                                              | 说明                                                                                             |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `@syncshio/kano-plugin-sdk`                                     | 全部 TypeScript 契约、`definePlugin()`、`defineService()`、内置服务令牌、Vue Composables、结构化错误守卫、`formatFileSize`、`readPngMetadata`、清单与版本校验函数 | 可随插件打包或仅作类型导入                                                                       |
| `@syncshio/kano-plugin-sdk/host`                                | 38 个宿主共享 Vue 组件与 8 个启动纯函数                                                                                                                           | 由 `kanoPlugin()` 自动处理构建 external 与 DevServer 运行时桥接；在 Node/Vitest 下导入安全不抛错 |
| `@syncshio/kano-plugin-sdk/vite`                                | `kanoPlugin()` Vite 插件、`checkPluginProject()`、`packPluginDirectory()`                                                                                         | 自动注入 Vue SFC 编译、CSS 命名、Tailwind 预设挂载、SourceMap 与本地 DevServer HMR 桥接          |
| `@syncshio/kano-plugin-sdk/tailwind`                            | `kanoTailwindPreset`                                                                                                                                              | 映射 `var(--kano-*)` 语义色板、圆角、阴影与过渡变量，自动适配 Kano 深浅色主题                    |
| `@syncshio/kano-plugin-sdk/testing`                             | `mountPluginComponent`、`mount`、`createMockPluginApi`、`createMockAppPluginApi`、`setupPluginTestHost`、`HostNode`、`button`、`click`                            | 纯 Node 环境下毫秒级测试依赖 `/host` 共享组件与 `PluginApi` 的插件页面                           |
| `@syncshio/kano-plugin-sdk/styles/tokens.css`                   | 静态 CSS 设计变量参考表                                                                                                                                           | 供 IDE CSS 变量补全或独立文档预览参考                                                            |
| `@syncshio/kano-plugin-sdk/schemas/plugin-manifest.schema.json` | `plugin.json` JSON Schema（Draft 2020-12）                                                                                                                        | 支持在 `plugin.json` 中通过 `$schema` 获得编辑器自动补全与静态校验                               |
| `npx kano-plugin <dev\|build\|check\|pack>`                     | 官方插件开发、预检与打包 CLI                                                                                                                                      | 一键启动本地热重载 DevServer、校验清单与依赖约束、生成生产包或 `.tgz` 测试归档                   |

## 一键脚手架快速开始

推荐使用官方脚手架 [`@syncshio/create-kano-plugin`](./packages/create-kano-plugin/README.md) 初始化项目（提供 `tool`、`app`、`model-market` 三套模板，内置 Vite、Tailwind、Vitest、GitHub Actions CI/发布工作流与 `AGENTS.md`）：

```bash
npm create @syncshio/kano-plugin@latest my-plugin
cd my-plugin
npm install
npm run dev
```

在已安装的 Kano 客户端中进入 **设置 → 桌面客户端** 开启 **插件开发者模式**，`kano-plugin dev` 会自动通过本地回环开发桥握手挂载插件：

- 修改 `.vue` 组件与样式将通过 Vite HMR **即时热更新**；
- 修改 `plugin.json` 保存时自动触发宿主原子重载，语法写坏时保留上一可用版本并在客户端内置 **「插件开发台」** 高亮提示；
- 当本地开发插件与已安装的预装/市场插件同 ID 时，自动挂起原托管版本进入 **「开发接管中」** 状态，停止 `kano-plugin dev` 后自动恢复原版本。

## 最小配置示例

### 1. `vite.config.ts`

```ts
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { kanoPlugin } from '@syncshio/kano-plugin-sdk/vite'

export default defineConfig({
  plugins: [vue(), kanoPlugin()]
})
```

### 2. `tailwind.config.js`

```js
import { kanoTailwindPreset } from '@syncshio/kano-plugin-sdk/tailwind'

/** @type {import('tailwindcss').Config} */
export default {
  presets: [kanoTailwindPreset],
  content: {
    relative: true,
    files: ['./src/**/*.{ts,vue}']
  }
}
```

### 3. `plugin.json`

```json
{
  "$schema": "./node_modules/@syncshio/kano-plugin-sdk/src/schemas/plugin-manifest.schema.json",
  "manifestVersion": 1,
  "id": "my-plugin",
  "name": "示例工具",
  "version": "0.1.0",
  "description": "向 Kano 侧边栏添加独立工具页",
  "keywords": ["kano-plugin"],
  "engines": {
    "kano": "^1.0.4",
    "pluginSdk": "^1.3.0"
  },
  "runtime": {
    "entry": "./dist/entry.js",
    "style": "./dist/style.css"
  },
  "permissions": {
    "storage": true
  }
}
```

## 文档导航

| 文档                                                        | 内容说明                                                                                    |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [清单、权限与版本兼容](docs/manifest-and-permissions.md)    | `plugin.json` 字段规范、权限能力表（含 `gallery`）、插件设置声明、Schema 校验与版本范围工具 |
| [运行时 API 与生命周期](docs/plugin-api.md)                 | `PluginApi` / `AppPluginApi` 公开命名空间、Vue Composables、结构化错误守卫与生命周期管理    |
| [贡献点、UI 插槽与跨插件服务](docs/contributions-and-ui.md) | 页签、独立页面、7 大 UI 插槽、应用动作、命令、拖入处理及 `defineService` / 内置服务契约     |
| [应用启动、参数编译与启动管道](docs/launch-and-params.md)   | 应用识别与导入、4 种启动入口、声明式参数编译框架、预检诊断与有序启动参与者                  |
| [Provider 契约与安装配方](docs/providers-and-recipes.md)    | Git / Binary / npm 版本管理、本地模型库、扩展管理、全局模型市场与 `InstallRecipe`           |
| [宿主共享组件与工具函数](docs/host-components.md)           | `@syncshio/kano-plugin-sdk/host` 全部 38 个共享组件与 8 个纯工具函数参考                    |
| [构建、调试与发布规范](docs/packaging-and-publishing.md)    | `kanoPlugin()` 构建、本地热更新 DevServer、插件开发台排错、Vitest 测试与 npm 发布规范       |

## 本仓库开发与构建

```bash
npm ci
npm run build
npm run typecheck
npm test
```
