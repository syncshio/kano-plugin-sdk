# 运行时 API 与生命周期

插件入口通过 `definePlugin()` 导出插件定义。宿主激活插件时会先注册静态贡献，再调用 `activate(api)`；不同入口收到的 API 实例分为全局作用域的 `PluginApi` 和绑定特定应用实例的 `AppPluginApi`。

## 生命周期与资源清理

### 执行顺序

1. 宿主加载插件入口模块。顶层模块仅用于声明定义，**不得在顶层启动定时器、请求、订阅或其他需要清理的副作用任务**。
2. 宿主注册 `definePlugin()` 中声明的静态贡献（`app.tabs`、`app.actions`、`commands`、`pages`、`slots`、`drops`、`recipes`、`launchParticipants`、`modelMarkets`）。
3. 宿主调用 `activate(api)`。
4. 当插件停用、卸载、更新或切换工作区时：
   - 宿主自动撤销该插件的所有静态与动态贡献、通过 SDK 建立的订阅，并执行通过 `api.onDispose()` 登记的清理回调；
   - 由该作用域发起的后台任务（`api.tasks.run`）、确认框（返回 `false`）及可中止异步请求会收到取消信号；
   - 若声明了 `deactivate()`，宿主调用它完成收尾。

### `PluginApi` 与 `AppPluginApi` 作用域

| 入口场景                                                                                                                            | 接收的 API                                                        | 回收时机                                   |
| ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------ |
| `activate(api)`、`commands[].run(api)`、独立页面 `pages`、`home:sections` 插槽、`drops`、模型市场上下文、大部分 provider 回调       | `PluginApi`                                                       | 插件停用或工作区切换时                     |
| `app.tabs` 页签组件、应用内插槽（`app:*`、`workbench:panel`）、`app.actions[].run(app, api)`、`app.onInstalled`、`app.beforeUpdate` | `AppPluginApi`（额外提供 `api.app`）                              | 插件停用、工作区切换或**对应应用被移除**时 |
| `titlebar:status` 插槽                                                                                                              | 当前位于应用工作区时为 `AppPluginApi`，非应用页面时为 `PluginApi` | 随当前渲染上下文更新                       |

> **统一订阅句柄**：所有订阅与动态注册方法均返回 `PluginSubscriptionToken`（`{ id, dispose() }`）。在 Vue 组件作用域中调用 `api.services.watch`、`api.downloads.observe`、`api.system.observeHardware` 时，组件卸载会自动释放订阅；组件外注册则随所属 API 作用域自动释放，也可随时调用 `token.dispose()` 提前释放。
>
> **自有资源**：插件自行创建的定时器、原生事件监听、异步创建的 Vue watcher 等资源，必须通过 `api.onDispose()` 登记清理。

```ts
import { definePlugin } from '@syncshio/kano-plugin-sdk'

export default definePlugin({
  activate(api) {
    const controller = new AbortController()
    const timer = setInterval(() => {
      api.logger.debug('tick')
    }, 5_000)

    api.onDispose(() => {
      clearInterval(timer)
      controller.abort()
    })
  }
})
```

---

## `PluginApi` 命名空间参考

### 1. 元信息、日志与清理

#### `api.meta` (`PluginMetaApi`)

| 方法                 | 返回值    | 说明                                 |
| -------------------- | --------- | ------------------------------------ |
| `getPluginId()`      | `string`  | 当前插件的 ID（来自 `plugin.json`）  |
| `getPluginVersion()` | `string`  | 当前插件版本号                       |
| `getKanoVersion()`   | `string`  | 当前 Kano 客户端版本号               |
| `isRemoteServer()`   | `boolean` | 当前连接的工作区是否为远程执行服务器 |

#### `api.logger` (`PluginLoggerApi`)

提供 `debug(message, ...args)`、`info(...)`、`warn(...)`、`error(...)`，按插件维度记录日志。

#### `api.onDispose(dispose)`

登记同步或异步清理函数（`() => void | Promise<void>`），返回 `PluginSubscriptionToken`（提前调用 `dispose()` 可取消登记）。

---

### 2. 应用管理与绑定实例

#### `api.apps` (`PluginAppsApi`)

| 方法                                              | 签名                                                            | 归属与可见性说明                                                                                                                 |
| ------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `list()`                                          | `() => readonly AppInstance[]`                                  | 返回当前工作区中**本插件拥有**的完整只读实例列表                                                                                 |
| `list(pluginId)`                                  | `(pluginId: string) => readonly PublicAppInstance[]`            | 查询其他插件的实例，仅暴露脱敏公开字段（`id`、`name`、`pluginId`、`status`、`webUrl`、`icon`、`color`）；`webUrl` 仅保留源与路径 |
| `getParams(appId)`                                | `(appId: string) => Record<string, unknown>`                    | 读取应用参数；**仅限本插件拥有的应用**                                                                                           |
| `setParam(appId, key, value)`                     | `(appId: string, key: string, value: unknown) => Promise<void>` | 保存单个应用参数；**仅限本插件拥有的应用**                                                                                       |
| `getRuntime(appId)`                               | `(appId: string) => LaunchSessionState`                         | 读取应用运行会话状态快照；**仅限本插件拥有的应用**                                                                               |
| `start(appId)` / `stop(appId)` / `restart(appId)` | `(appId: string) => Promise<void>`                              | 启动、停止或重启指定应用                                                                                                         |
| `openTab(appId, target)`                          | `(appId: string, target: string) => Promise<void>`              | 打开指定应用的目标页签（支持宿主内置 ID、本插件局部页签 ID 或完整 `pluginId:tabId`）                                             |
| `executeWebviewScript(appId, script, options?)`   | `<T>(appId: string, script: string, options?) => Promise<T>`    | 在指定运行中应用的内嵌 WebUI 中执行脚本（默认自动切到 `webview` 页签并等待页面就绪）；**仅限本插件拥有的应用**                   |

#### `api.app` (`PluginBoundApp`，仅 `AppPluginApi`)

绑定当前上下文应用实例的便捷句柄：

- `id: string`、`pluginId: string`
- `getInstance(): AppInstance | PublicAppInstance | undefined`（跨插件访问时为脱敏后的 `PublicAppInstance`）
- `switchTab(tabId: string): void`
- `executeWebviewScript(script, options?)`、`getParams()`、`setParam(key, value)`、`getRuntime()`（仅当该应用属于当前插件时可用）
- `start()`、`stop()`、`restart()`

---

### 3. 动态贡献注册（`api.contribute`）

在运行期动态注册以下 8 类贡献，均返回可随时撤销的 `PluginSubscriptionToken`：

- `tab(tab: PluginWorkspaceTab)`
- `page(page: PluginPage)`
- `slot(slot: PluginUiSlot)`
- `command(command: PluginCommand)`
- `action(action: PluginAppAction)`
- `launchParticipant(participant: PluginLaunchParticipant)`（拦截跨插件或全局应用时需声明 `permissions.launchPipeline: true`）
- `drop(handler: DropHandlerRegistration)`
- `recipe(recipe: InstallRecipe)`

各类贡献的完整契约见 [贡献点、UI 插槽与跨插件服务](contributions-and-ui.md)。

---

### 4. 宿主界面交互（`api.ui`）

| 方法                                         | 签名                                                              | 说明                                                                                                                                                                                   |
| -------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `openDirectory(options?)`                    | `({ title?, defaultPath? }) => Promise<string \| null>`           | 打开面向当前执行端的目录选择器，取消返回 `null`                                                                                                                                        |
| `openFile(options?)`                         | `({ title?, defaultPath?, filters? }) => Promise<string \| null>` | 打开文件选择器；`filters` 为 `{ name: string; extensions: string[] }[]`（扩展名不带点）                                                                                                |
| `openPage(pageId)`                           | `(pageId: string) => Promise<void>`                               | 打开已注册的插件独立页面，支持本插件局部 ID 或完整 `pluginId:pageId`                                                                                                                   |
| `openServerManager()`                        | `() => Promise<void>`                                             | 跳转到当前工作区的服务器与硬件管理页面                                                                                                                                                 |
| `confirm(options)`                           | `(options: string \| PluginConfirmOptions) => Promise<boolean>`   | 打开宿主确认框；支持 `title`、`message`、`confirmText`、`cancelText`、`type`（`'info' \| 'warning' \| 'danger'`）。取消或作用域销毁时返回 `false`                                      |
| `toast`                                      | `PluginToast`                                                     | 弹出宿主消息通知：`info / success / warning / error(title, message?, options?)` 返回 toast ID；`remove(id)` 关闭；`exception(title, cause, fallbackMessage?, options?)` 格式化异常提示 |
| `notifyDesktop(title, body)`                 | `(title: string, body: string) => void`                           | 发送操作系统级桌面通知                                                                                                                                                                 |
| `downloadTextFile(filename, content, type?)` | `(filename: string, content: string, type?: string) => void`      | 在本机侧触发文本文件保存（如导出 JSON 或日志）                                                                                                                                         |

`PluginToastOptions` 支持 `duration`、`closable`、`dedupeKey` 以及带回调的 `action` / `cancel` 按钮（`{ label, onClick }`）。

---

### 5. 设置与持久化存储

#### `api.settings` (`PluginSettingsApi`)

访问 `plugin.json` 中 `settings` 声明的配置项，**无需 `permissions.storage`**：

- `get<T>(key: string): Promise<T>` — 读取值，未设置时返回清单声明的 `default`
- `getAll(): Promise<Record<string, unknown>>` — 读取整份设置快照
- `set(key: string, value: unknown): Promise<void>` — 写入单个设置项
- `onChange(handler: (settings: Record<string, unknown>) => void): PluginSubscriptionToken` — 订阅设置保存后的整份快照变更

#### `api.storage` (`PluginStorageApi`)

插件私有键值持久化存储，**需声明 `permissions.storage: true`**：

- `get<T>(key: string): Promise<T | null>`
- `set<T>(key: string, value: T): Promise<void>`
- `delete(key: string): Promise<void>`
- `namespace(scopeId: string): PluginStorageApi` — 创建隔离的子命名空间（如按 `appId` 划分数据）

---

### 6. 执行端文件系统（`api.fs`）

访问当前工作区所连接执行端（本机或远程服务器）的文件系统。

**读取类方法（需 `permissions.fs` 包含 `'read'`）：**

| 方法                                        | 签名                                                                                                   | 说明                                                                       |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| `exists(path)`                              | `(path: string) => Promise<boolean>`                                                                   | 判断路径是否存在                                                           |
| `isDir(path)`                               | `(path: string) => Promise<boolean>`                                                                   | 判断路径是否为目录                                                         |
| `stat(path)`                                | `(path: string) => Promise<{ size: number; is_dir: boolean; mod_time: string }>`                       | 读取文件或目录元数据                                                       |
| `listDir(path)`                             | `(path: string) => Promise<Array<{ name: string; is_dir: boolean; size: number; mod_time?: string }>>` | 列出目录直接子项                                                           |
| `readFile(path)`                            | `(path: string) => Promise<string>`                                                                    | 读取文本文件内容                                                           |
| `readTextFile(path)`                        | `(path: string) => Promise<{ content: string; version: string }>`                                      | 读取文本文件及其乐观并发版本号                                             |
| `fileContains(path, pattern, useRegex?)`    | `(path: string, pattern: string, useRegex?: boolean) => Promise<boolean>`                              | 检查文件内容是否匹配指定子串或正则表达式                                   |
| `mediaFileUrl(path, modified?, variant?)`   | `(path: string, modified?: string, variant?: 'thumbnail') => string`                                   | 生成可用于 `<img>` / `<video>` 的媒体访问 URL；传 `'thumbnail'` 获取缩略图 |
| `readPngMetadata(path, modified?, signal?)` | `(path: string, modified?: string, signal?: AbortSignal) => Promise<Record<string, string>>`           | 解析 PNG 图片中的文本元数据块                                              |
| `downloadToLocal(path)`                     | `(path: string) => Promise<string \| null>`                                                            | 打开本机保存对话框并将执行端文件下载到本地，返回保存路径或 `null`          |

**写入类方法（需 `permissions.fs` 包含 `'write'`）：**

| 方法                                                | 签名                                                                                                        | 说明                             |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `mkdir(path)`                                       | `(path: string) => Promise<void>`                                                                           | 递归创建目录                     |
| `createFile(path)`                                  | `(path: string) => Promise<void>`                                                                           | 创建空文件                       |
| `writeFile(path, content)`                          | `(path: string, content: string) => Promise<void>`                                                          | 覆写文本文件                     |
| `saveTextFile(path, content, expectedVersion)`      | `(path: string, content: string, expectedVersion: string) => Promise<{ content: string; version: string }>` | 带乐观锁版本号校验的安全文本保存 |
| `rename(oldPath, newPath)`                          | `(oldPath: string, newPath: string) => Promise<void>`                                                       | 重命名或移动文件/目录            |
| `trash(path)`                                       | `(path: string) => Promise<void>`                                                                           | 移至执行端系统回收站             |
| `removeFile(path)`                                  | `(path: string) => Promise<void>`                                                                           | 永久删除文件                     |
| `removeDir(path)`                                   | `(path: string) => Promise<void>`                                                                           | 递归删除目录                     |
| `removeOldBinary(appId, path, executable, current)` | `(appId: string, path: string, executable: string, current: string) => Promise<void>`                       | 清理应用旧版二进制文件           |

---

### 7. 执行端网络请求（`api.http`）

在执行端发起 HTTP(S)、表单上传、流式响应与 WebSocket 连接（**需声明 `permissions.http: true`**）。

| 方法                                    | 签名                                                                                                      | 说明                                                                                                                                                                                                                   |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get(url, options?)`                    | `(url: string, options?: RequestOptions) => Promise<HttpResponse>`                                        | 发起 GET 请求，返回 `{ status_code, headers, body }`                                                                                                                                                                   |
| `getJson<T>(url)`                       | `<T = unknown>(url: string) => Promise<T>`                                                                | 发起 GET 并解析 JSON 响应                                                                                                                                                                                              |
| `postJson(url, body, options?)`         | `(url: string, body: unknown, options?: RequestOptions) => Promise<HttpResponse>`                         | 发送 JSON 请求体                                                                                                                                                                                                       |
| `postForm(url, options)`                | `(url: string, options: HttpPostFormOptions) => Promise<HttpResponse>`                                    | 发送 `multipart/form-data`（支持 `fields` 与 `files: HttpMultipartFile[]`，文件内容以 `data_base64` 传递）                                                                                                             |
| `stream(options, onData, signal?)`      | `(options: HttpStreamOptions, onData: (data: string) => void, signal?: AbortSignal) => Promise<void>`     | 消费流式 HTTP 响应（如 SSE/流式推理）；`timeout` 为总超时秒数（默认 600 秒）                                                                                                                                           |
| `websocket(options, handlers, signal?)` | `(options: HttpWebSocketOptions, handlers: HttpWebSocketHandlers, signal?: AbortSignal) => Promise<void>` | 建立执行端 WebSocket 订阅；支持 `onOpen` / `onText` / `onBinary(base64Data)` / `onClose` / `onError`，并通过 `timeout`、`binaryMinIntervalMs`（默认 150ms）与 `maxBinaryBytes`（默认 2 MiB）控制握手超时与二进制帧限流 |

`RequestOptions` 支持 `{ headers?: Record<string, string>; timeout?: number; no_redirect?: boolean }`。流式与 WebSocket 请求在插件停用或作用域销毁时会自动中止。

---

### 8. 执行端 Git 与 Python 能力

#### `api.git` (`PluginGitApi`，需声明 `permissions.git: true`)

| 方法                                         | 说明                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| `clone(url, path, options?)`                 | 克隆仓库，支持 `{ branch?, depth?, timeoutMs? }`，返回 `{ path, commit }`       |
| `checkout(path, ref, options?)`              | 切换到指定分支、标签或提交，返回 `PluginGitCommit`                              |
| `getRepoInfo(path, forceReload?)`            | 读取当前分支、提交、远端地址与工作区脏状态（`PluginGitRepoInfo`）               |
| `batchGetRepoBasicInfo(paths, forceReload?)` | 批量查询多个目录的基础仓库信息，适合扩展列表扫描                                |
| `fetch(path, options?)`                      | 拉取远端更新信息                                                                |
| `pull(path, options?)`                       | 拉取并更新当前分支                                                              |
| `checkUpdates(path)`                         | 检查本地落后远端的提交数 `{ has_updates, local_commit, remote_commit, behind }` |

#### `api.python` (`PluginPythonApi`，需声明 `permissions.python: true`)

| 方法                                                               | 说明                                                                                                         |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `probe(pythonPath, probe, options?)`                               | 使用指定 Python 解释器执行受控探测（可传 `timeoutMs` 与 `execution` 环境变量快照），返回 `PythonProbeResult` |
| `freeze(pythonPath)`                                               | 导出环境已安装包列表（`requirements` 格式文本）                                                              |
| `syncFrozen({ pythonPath, requirementsPath, index?, timeoutMs? })` | 将环境同步至指定的冻结依赖文件                                                                               |
| `listPackages(pythonPath)`                                         | 返回已安装 Python 包与版本列表 `Array<{ name: string; version: string }>`                                    |

---

### 9. 硬件遥测、系统外壳与后台任务

#### `api.system` (`PluginSystemApi`，需声明 `permissions.systemMetrics: true`)

读取与订阅当前执行端的 CPU、内存与 GPU 硬件遥测，由宿主统一采集并共享推送：

- `getSnapshot(): PluginHardwareSnapshot | null` — 获取最新缓存快照（缺失测量值为 `null`，实测 `0` 值保留）
- `observeHardware(listener): PluginSubscriptionToken` — 立即交付当前快照，并在后续变化时回调
- `refresh(): Promise<void>` — 主动请求刷新采样

`PluginHardwareSnapshot` 包含 `serverId`、`serverName`、`isRemote`、`connected`、`updatedAt`、`cpuPercent`、`memory`（`usedBytes` / `totalBytes` / `usedPercent`）与 `gpus: PluginHardwareGpuSnapshot[]`（`id`、`name`、`vendor?`、`vramUsedBytes`、`vramTotalBytes`、`vramUsedPercent`、`utilizationPercent?`、`temperatureC?`、`powerWatts?`）。

#### `api.shell` (`PluginShellApi`)

需按方法在 `permissions.shell` 中声明对应权限项：

- `openExternal(url: string): Promise<void>` — 需 `'openExternal'`
- `openFolder(path: string): Promise<void>` — 需 `'openFolder'`
- `showItemInFolder(path: string): void` — 需 `'showItemInFolder'`

#### `api.downloads`

接入宿主下载队列与任务中心：

- `enqueue({ url, directory, filename?, appId? }): Promise<string>` — 将文件加入下载队列并返回下载任务 ID
- `list(): readonly PluginDownload[]` — 获取当前下载列表快照
- `observe(onChange): PluginSubscriptionToken` — 立即交付并在列表变化时推送快照

#### `api.tasks` (`PluginTasksApi`)

将插件耗时异步操作纳入宿主「任务与下载中心」统一展示进度与取消控制：

```ts
const count = await api.tasks.run(
  { title: '扫描元数据', subtitle: app.name, cancellable: true },
  async (task, signal) => {
    for (let i = 0; i < files.length; i++) {
      if (signal.aborted) throw new DOMException('已取消', 'AbortError')
      task.update({ detail: files[i], progress: Math.round(((i + 1) / files.length) * 100) })
      await processFile(files[i], signal)
    }
    return files.length
  }
)
```

---

### 10. 模型库、扩展管理与启动工具

#### `api.models`

- `list(appId: string): Promise<ModelInfoFromBackend[]>` — 读取指定应用的本地模型库缓存列表
- `openMarket(search: string, appId?: string, categoryId?: string): Promise<void>` — 打开模型市场并预填搜索词与目标下载应用/分类

#### `api.extensions` (`PluginExtensionsApi`)

- `toggle(appId, extensionId, enabled): Promise<void>` — 启用或停用应用扩展
- `defaultScan(ctx, config, options?)` — 复用宿主默认扩展目录扫描逻辑
- `defaultToggle(ctx, config, extensionId, enabled)` — 复用宿主默认扩展启停逻辑
- `installBatch(appId, packages, onProgress?): Promise<ExtensionBatchResult>` — 批量安装扩展包并处理依赖；**仅限本插件拥有的应用**

#### `api.launch` (`PluginLaunchTools`)

包含全部 8 个 `LaunchHelpers` 纯函数（详见 [宿主共享组件与工具函数](host-components.md#共享纯工具函数)），外加 6 个运行期编译与预检工具：

- `compileLaunchProvider(facts, provider, customize?)` — 执行声明式参数编译（仅限本插件拥有的应用）
- `runRuntimeProbe(facts, probe, options?)` — 执行带缓存的运行时探针（仅限本插件拥有的应用）
- `checkDuplicateExtensions(facts, relativeDir?)` — 检查重复扩展目录（仅限本插件拥有的应用）
- `checkVCRuntime(id?)` — 检查 Windows VC++ 运行库
- `checkHttpPort(port, id?, host?, paramId?, protocol?)` — 检查端口占用状态
- `checkPaths(requirements)` — 批量检查文件/目录存在性并生成诊断结果

---

### 11. 事件、应用生命周期、会话与跨插件服务

#### `api.events` (`PluginEventsApi`)

同一工作区内的插件事件总线：

- `emit<T>(event: string, payload: T): void` — **事件名必须以 `<当前插件ID>:` 为前缀且冒号后非空**（例如 `my-plugin:updated`），否则抛出异常
- `on<T>(event: string, handler: (payload: T) => void): PluginSubscriptionToken` — 可订阅本插件或其他插件发布的任意主题

#### `api.appLifecycle` (`PluginAppLifecycleApi`)

订阅应用生命周期事件（`api.appLifecycle.on(event, handler)`）。包含完整启动计划或应用参数的事件仅向应用所属插件投递。

| 事件分组 | 事件名                                                                                                         | 主要载荷字段                                                  |
| -------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 启动阶段 | `launch:phase-changed`                                                                                         | `appId`, `runId`, `seq`, `phase`, `previousPhase`, `status`   |
| 启动诊断 | `launch:diagnostics-updated`                                                                                   | `appId`, `runId`, `seq`, `plan`, `error?`                     |
| 启动进程 | `launch:will-start` / `launch:started` / `launch:output` / `launch:ready` / `launch:stopped` / `launch:failed` | 均含 `appId`, `runId`, `seq` 及对应状态、日志、URL 或错误信息 |
| 安装流程 | `install:started` / `install:step-progress` / `install:completed` / `install:failed` / `install:cancelled`     | `appId?`, `sessionId` 及步骤进度或错误                        |
| 下载任务 | `download:started` / `download:progress` / `download:paused` / `download:completed` / `download:failed`        | `appId?`, `downloadId` 及进度或错误                           |
| 应用登记 | `app:registered` / `app:unregistered` / `app:params-changed`                                                   | `appId`, `pluginId`, (`params`)                               |
| 扩展变更 | `extension:installed` / `extension:uninstalled` / `extension:updated` / `extension:toggled`                    | `appId`, `extensionId`, (`enabled`)                           |

#### `api.sessions.launch` (`PluginSessionsApi`)

通过 `api.sessions.launch.get(appId)` 获取 `SessionHandle<LaunchSessionState, LaunchSessionEvent> | null`：

- `handle.getState()` 返回包含 `phase`（`LaunchSubPhase`）、`status`（`AppStatus`）、`runId`、`submitted`、`needsRestart`、`processId`、`executionId`、`logs`、`webUrl`、`error`、`readinessError`、`startedAt` 的当前状态快照。
- `handle.events.on(handler, { replay?: boolean })` 订阅会话事件流（`phase`、`status`、`error`、`web-url`、`log`、`logs-cleared`、`reset`）；传 `{ replay: true }` 可重放缓冲事件。
- `handle.events.snapshot()` 返回已缓存的事件快照数组。

#### `api.services` (`PluginServicesApi`)

类型化跨插件服务注册与发现（`provide`、`consume`、`list`、`watch`），详见 [跨插件服务与内置契约](contributions-and-ui.md#跨插件服务与内置契约)。

#### `api.gallery` (`PluginGalleryApi`，需声明 `permissions.gallery: true`)

访问当前执行端 SQLite 媒体索引与图库批处理能力：

- `scan(roots, force?)`、`query(request)`、`tree(root)`、`facets(params)`、`getDetail(path)`
- `setFavorite(paths, favorite)`、`setNote(path, note)`
- `listTags(roots?)`、`createTag(name, color?)`、`updateTag(id, name, color?)`、`deleteTag(id)`、`tagFiles(paths, addTagIds?, removeTagIds?)`
- `renameFile(path, newName)`、`moveFiles(paths, targetDir, copy?, targetRoot?)`、`trashFiles(paths)`

#### `api.rpc` (`PluginRpcApi`)

底层执行端 RPC 通道。本地开发者模式（`kano-plugin dev`、链接本地目录、导入 `.tgz` 测试包）下允许实验调用并在「插件开发台」提示；通过插件市场分发的社区包禁止直接调用 `api.rpc`，请使用上述公开语义化能力门面。

---

## 响应式 Vue Composables 与结构化错误处理

`@syncshio/kano-plugin-sdk` 根入口内置了自动绑定组件卸载清理与竞态保护的辅助函数：

- **Vue Composables**：
  - `usePluginSettings(api, defaults)` — 返回 `{ settings, loading, update, reload }`，自动合并默认值、防陈旧初始读取覆盖并在保存失败时回滚。
  - `useHardwareSnapshot(api)` — 返回 `{ snapshot, refresh }` 响应式硬件遥测。
  - `useDownloads(api)` — 返回响应式下载任务列表 `Ref<readonly PluginDownload[]>`。
  - `useLaunchSession(api, appId)` — 返回 `{ state, events }` 响应式启动会话状态。
  - `usePluginService(api, token)` — 返回 `{ primary, providers }` 响应式跨插件服务引用。
- **结构化错误守卫**：
  - `PluginErrorCode`（标准 JSON-RPC 与宿主错误码常量，如 `PERMISSION_DENIED`、`FILE_NOT_FOUND`、`CONFLICT`、`CANCELED`、`TIMEOUT`）
  - `isPluginError(err)`、`getPluginErrorCode(err)`、`getPluginErrorDetail(err)`
  - `isPermissionError(err)` / `isPluginPermissionError(err)`（可读取 `err.permission` 与 `err.manifestSnippet`）、`isNotFoundError(err)`、`isConflictError(err)`、`isCancelledError(err)`、`isTimeoutError(err)`
- **媒体与文件纯函数**：`formatFileSize(bytes)`、`readPngMetadata(buffer)`。
