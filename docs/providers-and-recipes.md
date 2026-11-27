# Provider 契约与安装配方

除了核心启动能力外，SDK 为应用版本管理、本地模型库、应用扩展、全局模型市场以及一键安装/整合包配方提供了完整的结构化契约。

## 版本管理（`app.versionProvider`）

`VersionProvider` 是一个按 `kind` 区分的联合类型：`'git' | 'binary' | 'npm'`。宿主依据 `kind` 自动展示对应的版本查询、切换与安装界面。

### 1. Git 版本管理（`GitVersionProvider`）

Git 仓库型应用必须显式声明 `kind: 'git'`：

```ts
import type { GitVersionProvider } from '@syncshio/kano-plugin-sdk'

const versionProvider: GitVersionProvider = {
  kind: 'git',
  defaultBranch: 'main',
  recommendedRemotes: [
    { id: 'upstream', name: '官方仓库', url: 'https://github.com/owner/app.git', isDefault: true }
  ],
  presets: [{ id: 'stable', name: '稳定分支', branch: 'main', isRecommended: true }],
  getChangelogUrl: () => 'https://github.com/owner/app/releases'
}
```

此外还支持可选方法 `getRecommendedVersion()`、`getRepository()` 与 `getPresetVersions()`。

### 2. 二进制发行包版本管理（`BinaryVersionProvider`）

适用于预编译原生软件（不依赖 Git 仓库与 Python 环境）。支持 **GitHub Releases 声明式源** 与 **自定义源（`CustomBinarySource`）** 两种模式：

```ts
import type { BinaryVersionProvider } from '@syncshio/kano-plugin-sdk'

// 模式 A：GitHub Release 声明式源
const githubBinaryProvider: BinaryVersionProvider = {
  kind: 'binary',
  executableParam: 'executable',
  defaultExecutable: 'server.exe',
  source: { type: 'github', repository: 'owner/project' },
  variants: [
    {
      id: 'cpu',
      label: 'CPU',
      os: 'windows',
      arch: 'amd64',
      executable: 'server.exe',
      archives: [
        // {version} 自动展开为发行标签；支持多包合并与 stripComponents
        { name: 'project-{version}-windows-x64.zip', format: 'zip', stripComponents: 0 }
      ]
    }
  ]
}
```

```ts
// 模式 B：自定义源（CustomBinarySource）
const customBinaryProvider: BinaryVersionProvider = {
  kind: 'binary',
  executableParam: 'executable',
  source: {
    type: 'custom',
    async listReleases({ page, version }, api) {
      // 每页最多返回 30 条，或按精确 version 返回对应发行版
      return []
    },
    async resolveInstallPlan({ app, release, variant }, api) {
      return {
        executable: 'bin/server',
        archives: [
          {
            name: 'server.tar.gz',
            url: 'https://example.com/releases/server.tar.gz',
            sha256: '...',
            format: 'tar.gz',
            stripComponents: 1
          }
        ]
      }
    }
  },
  variants: [{ id: 'linux-x64', label: 'Linux x64', os: 'linux', arch: 'amd64' }]
}
```

- 宿主会校验发行附件名称与 SHA-256 摘要，在新目录完成解压与文件校验后原子更新启动参数（`executableParam`）与 `binaryVersions` 记录，不覆盖其他启动参数。

### 3. npm 版本管理（`NpmVersionProvider`）

适用于以应用本地 Node 与 npm 包形式分发的软件：

```ts
import type { NpmVersionProvider } from '@syncshio/kano-plugin-sdk'

const npmVersionProvider: NpmVersionProvider = {
  kind: 'npm',
  packageName: '@scope/app',
  registry: 'https://registry.npmjs.org' // 可选，默认使用官方源
}
```

宿主基于应用选定的 Node 与配套 npm 提供版本列表、标签与 `nodeEngine` 兼容信息展示，并支持升级、降级与重装。

---

## 本地模型库（`app.modelProvider`）

声明应用可扫描和下载的本地模型目录分类及自定义模型操作：

```ts
import type { ModelProvider } from '@syncshio/kano-plugin-sdk'

const modelProvider: ModelProvider = {
  launchModel: { pathParam: 'modelPath' }, // 用户选择模型启动时联动写入的参数
  categories: [
    {
      id: 'checkpoints',
      label: '大模型',
      icon: 'i-lucide-box',
      paths: ['models/checkpoints'],
      extensions: ['.safetensors', '.ckpt'],
      marketTypes: ['checkpoint'] // 声明后可作为模型市场下载目标
    }
  ],
  resolveCategoryLocation(app, category) {
    // 可根据应用参数动态计算扫描基路径、相对目录和额外只读共享目录（sharedPaths）
    return { paths: category.paths, basePath: app.path }
  },
  getActions: () => [{ id: 'copy-trigger', label: '复制模型路径', icon: 'i-lucide-copy' }],
  async executeAction(ctx, model, action, api) {
    if (action === 'copy-trigger') {
      api.ui.toast.info(model.fullPath)
    }
  }
}
```

- `ModelCategoryDef.sharedPaths` 用于附加同一执行端上的额外只读绝对扫描目录；从市场下载模型时仅写入 `paths`。
- 省略 `marketTypes` 的分类仅做本地扫描，不作为模型市场的下载目标。

---

## 应用扩展管理（`app.extensionProvider` & `app.extensionMarketProvider`）

### `ExtensionProvider`

控制应用内部插件/节点/扩展的扫描、安装、更新、卸载与启停：

| 方法                                               | 说明                                                                                                              |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `getConfig?(api)`                                  | 返回 `{ directory, supportsToggle, ignoreDirs? }`，可直接配合 `api.extensions.defaultScan` / `defaultToggle` 使用 |
| `resolveBasePath?(app, api)`                       | 解析扩展所在的基准目录                                                                                            |
| `scanExtensions?(ctx, api)`                        | 返回 `ExtensionInfo[]`                                                                                            |
| `installExtension?(ctx, gitUrl, branch, api)`      | 安装单个扩展                                                                                                      |
| `updateExtension?(ctx, extensionId, options, api)` | 更新扩展，可返回 `ExtensionUpdateResult` 描述脏工作区确认信息                                                     |
| `uninstallExtension?(ctx, extensionId, api)`       | 卸载扩展                                                                                                          |
| `toggleExtension?(ctx, extensionId, enabled, api)` | 切换启用/停用状态                                                                                                 |
| `getMarketplace?(ctx, api)`                        | 返回扩展市场条目 `ExtensionMarketItem[]`                                                                          |
| `checkUpdates?(ctx, extensionIds, options, api)`   | 批量检查更新并汇报进度，返回 `Map<string, boolean>`                                                               |
| `parseLoadReport?(logs, api)`                      | 从应用启动日志解析扩展加载报告：`{ loaded, failures: Array<{ name, path, reason }> } \| null`                     |
| `onInstalled?` / `onUpdated?`                      | 扩展安装或更新完成后的后置钩子                                                                                    |

### `ExtensionMarketProvider`

声明纯数据驱动的扩展市场数据源：

```ts
interface ExtensionMarketProvider {
  sources: Array<{
    id: string
    name: string
    url: string
    description?: string
    type?: 'json' | 'csv' | 'custom'
    transform?: (data: unknown) => unknown[]
  }>
  transform?: (data: unknown) => unknown[]
}
```

---

## 全局模型市场（`definePlugin({ modelMarkets })`）

`ModelMarketProvider` 独立于应用插件，任何插件均可贡献新的远端模型平台。

### 权限要求

必须在 `plugin.json` 的 `permissions.network` 中声明与 `provider.apiOrigins` 匹配的精确 HTTPS 来源（如 `["https://api.example.com"]`）。

### 接口契约

```ts
import type { ModelMarketProvider } from '@syncshio/kano-plugin-sdk'

const market: ModelMarketProvider = {
  id: 'example-hub',
  name: 'Example Model Hub',
  homepage: 'https://example.com',
  apiOrigins: ['https://api.example.com'],
  capabilities: {
    types: ['checkpoint', 'lora', 'llm', 'other'],
    baseModels: ['SDXL', 'Flux', 'Llama'],
    searchBy: ['name', 'author', 'tag'],
    sorts: [
      { label: '最多下载', value: 'downloads' },
      { label: '最新发布', value: 'newest' }
    ],
    periods: [{ label: '全部时间', value: 'all' }],
    apiKey: { label: 'API Token', helpUrl: 'https://example.com/settings/tokens' }
  },
  async search(query, context) {
    const data = await context.http.getJson(
      `https://api.example.com/models?q=${encodeURIComponent(query.search)}`
    )
    // 返回 { items: MarketModelSummary[], nextCursor?: string, total?: number }
    return transformPage(data)
  },
  async getDetail(id, context) {
    // 支持 description + descriptionFormat ('plain' | 'html' | 'markdown')
    // 以及可选的 descriptionHtml 和版本级 changelogHtml（由宿主净化后安全渲染）
    return fetchModelDetail(id, context)
  },
  async resolveDownload({ modelId, versionId, fileId }, context) {
    // 仅解析最终可下载链接，不在此处发起下载
    const url = await context.http.resolveDownload(
      `https://api.example.com/models/${modelId}/versions/${versionId}/files/${fileId}`
    )
    return { url, filename: `${fileId}.safetensors` }
  }
}
```

- `ModelMarketContext` 提供 `api: PluginApi`、`signal: AbortSignal` 和受来源白名单约束、由宿主自动注入平台会话凭据的 `http` 工具：
  - `http.getJson(url)` — 获取 JSON 响应
  - `http.getJsonPage?(url)` — 获取 JSON 响应并解析 HTTP `Link` 头中的下一页链接 `{ data, next? }`
  - `http.getText?(url)` — 获取纯文本/Markdown 内容（如仓库 README）
  - `http.resolveDownload(url)` — 在不拉取文件主体的前提下将鉴权地址解析为最终下载链接
- `ModelType` 支持：`'checkpoint' | 'lora' | 'lycoris' | 'vae' | 'embedding' | 'hypernetwork' | 'controlnet' | 'upscaler' | 'llm' | 'tts' | 'other'`。

---

## 安装与整合包配方（`recipes` / `api.contribute.recipe`）

通过 `InstallRecipe` 向 Kano 应用市场或整合包市场贡献一键安装（`install`）或向已有目录套用配置（`apply`）的声明式工作流。

```ts
import type { InstallRecipe } from '@syncshio/kano-plugin-sdk'

const recipe: InstallRecipe = {
  schemaVersion: 1,
  id: 'my-app-standard',
  version: '1.0.0',
  kind: 'app', // 'app'（应用市场）或 'bundle'（整合包市场）
  name: 'My App 标准安装',
  pluginId: 'my-app',
  platforms: [
    { os: 'windows', arch: 'amd64' },
    { os: 'linux', arch: 'amd64' }
  ],
  variables: [
    {
      id: 'branch',
      label: '分支',
      type: 'select',
      default: 'main',
      options: [{ label: '稳定版', value: 'main' }]
    }
  ],
  install: {
    steps: [
      {
        type: 'git.clone',
        label: '克隆仓库',
        params: {
          url: 'https://github.com/owner/app.git',
          path: '{{appPath}}',
          branch: '{{branch}}'
        }
      },
      {
        type: 'python.ensureEnvironment',
        label: '准备 Python 环境',
        params: { app_path: '{{appPath}}', version: '3.11' }
      },
      {
        type: 'pip.installRequirements',
        label: '安装依赖',
        params: { python_path: '{{pythonPath}}', requirements_path: '{{appPath}}/requirements.txt' }
      }
    ],
    result: {
      pythonPath: '{{pythonPath}}',
      params: { port: 8080 }
    }
  },
  recommendedModels: [
    {
      name: '示例基础模型',
      url: 'https://example.com/model.safetensors',
      directory: 'models/checkpoints',
      sha256: '...',
      description: '首次运行推荐下载'
    }
  ]
}
```

### 支持的步骤操作（`RecipeOperation`）

所有步骤及嵌套分组（`{ type: 'group', label, when?, steps }`）均可配置条件 `when: RecipeCondition`（支持 `os`、`arch`、`gpuVendor`、`varEquals` 及 `and`/`or`/`not` 组合）：

| 操作 `type`                | 主要参数                                                                                            | 用途                        |
| -------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------- |
| `download`                 | `url`, `path`, `sha256`                                                                             | 下载并校验文件              |
| `archive.extract`          | `path`, `destination`, `format` (`'zip' \| 'tar.gz'`), `strip_components?`, `merge?`, `if_missing?` | 解压归档                    |
| `git.clone`                | `url`, `path`, `branch?`, `depth?`, `recurse_submodules?`, `if_missing?`                            | 克隆 Git 仓库               |
| `git.checkout`             | `path`, `ref`, `fetch?`                                                                             | 检出指定分支/标签/提交      |
| `python.verify`            | `python_path`, `version`                                                                            | 校验 Python 解释器版本      |
| `python.ensureEnvironment` | `app_path`, `version`, `backend?`, `source?`, `index?`                                              | 准备托管 Python 环境        |
| `python.createVenv`        | `python_path`, `venv_path`, `if_missing?`                                                           | 创建虚拟环境                |
| `pip.install`              | `python_path`, `packages`, `index?`, `extra_args?`                                                  | 安装指定 Python 包          |
| `pip.installRequirements`  | `python_path`, `requirements_path`, `index?`, `constraints_path?`, `constraints?`                   | 安装 requirements 文件      |
| `node.ensureRuntime`       | `version`, `url`, `sha256`, `format`, `strip_components?`                                           | 准备托管 Node 运行时        |
| `npm.install`              | `app_path`, `packages`, `node_version?`, `node_path?`, `registry?`                                  | 使用应用 Node 安装 npm 依赖 |

`workflow.result` 可在执行成功后向登记的应用写入 `pythonPath`、`nodeVersion`、`params`、`env` 与 `binaryVersion`。
