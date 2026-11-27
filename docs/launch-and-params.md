# 应用启动、参数编译与启动管道

当插件在 `definePlugin({ app: { ... } })` 中提供 `PluginAppContribution` 时，可为桌面或本地 AI 应用提供完整的导入识别、参数表单、命令行编译、依赖检查、启动预检、WebUI 就绪检测与管道扩展能力。

## 应用识别、导入与更新钩子

| 字段 / 钩子          | 类型 / 签名                                                      | 说明                                                                                                        |
| -------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `app.identifiers`    | `PluginIdentifier[]`                                             | 声明式目录识别特征，支持 `file`、`folder`、`git-remote`、`package-json`、`requirements` 与可选权重 `weight` |
| `app.detect`         | `(path, api) => Promise<boolean>`                                | 补充探测回调；返回 `true` 额外计 1 分，也可在无静态规则匹配时单独使插件入选                                 |
| `app.discoverImport` | `(path, api) => Promise<AppImportDiscovery \| null>`             | 本地导入时自动发现建议名称、运行时路径（`pythonPath`/`nodePath`/`binaryPath`）与初始参数/环境变量           |
| `app.onInstalled`    | `({ app, mode, api }) => void \| Promise<void>`                  | 应用通过 `'install'`、`'apply'` 或 `'import'` 登记保存成功后触发                                            |
| `app.beforeUpdate`   | `(api, app, automaticSnapshot) => Promise<void \| (() => void)>` | 应用执行更新前触发；返回的清理函数会在更新完成、失败或暂停确认时执行                                        |
| `app.webview`        | `WebViewConfig`                                                  | 配置内置 WebUI 地址模板（`urlTemplate`、`defaultPort`、`portParamId?`、`autoOpen?`）及日志就绪回调          |

### `WebViewConfig.getReadyUrlFromLog`

当目标应用通过日志输出明确宣告就绪地址（例如带一次性登录令牌的 URL）时，可声明 `getReadyUrlFromLog(content, params)`：

- 声明此回调后由插件负责就绪识别，宿主不再执行默认匿名 HTTP 探测；
- 回调仅在日志明确指示服务已就绪时返回 HTTP(S) URL，否则返回 `null`，避免把普通文档链接误判为就绪信号。

---

## 启动入口（`LaunchEntry`）与运行时配置

`LaunchProvider.entry` 支持 4 种启动入口：

```ts
// 1. Python 脚本入口（可选 prelude 在脚本前插入解释器参数）
const pyEntry = { type: 'python', script: 'main.py', prelude: (ctx) => ['-u'] }

// 2. Node 脚本入口（省略 executable 时使用应用已配置的 nodePath）
const nodeEntry = { type: 'node', script: 'bin/cli.mjs', executable: { param: 'nodePath' } }

// 3. 原生可执行文件入口（支持静态路径或引用 pathKind: 'file' 参数）
const binEntry = { type: 'binary', path: { param: 'executable' } }

// 4. Shell 命令入口
const shellEntry = { type: 'shell', command: 'run.sh' }
```

- **原生可配置入口**：配合参数 `{ id: 'executable', type: 'path', pathKind: 'file', fileFilters: [{ name: 'GGUF', extensions: ['gguf'] }] }` 使用；相对路径从应用目录解析，由宿主统一校验文件存在性。
- **Node 入口**：`LaunchFacts.runtime.node` 提供已探测的 `{ path, version, environment }`，对应 PATH 会在预检前合入冻结的执行环境。
- **Python 入口与依赖**：
  - 在 `app.python` 中通过 `{ minVersion?, maxVersion?, candidates? }` 声明版本范围与可选解释器候选路径；
  - Python 入口默认检查应用根目录可选的 `requirements.txt`；可通过 `LaunchProvider.dependencies` 声明静态 `PythonDependencySpec`、基于 `LaunchFacts` 返回配置的函数，或传 `false` 禁用依赖检查；
  - 依赖诊断报告（`PythonDependencyReport`）包含 `satisfied`、`sources`、`issues`（`missing` / `version` / `python` / `unverified`）以及可选的 `conflicts`（`PythonDependencyConflict[]`）和 `advisories`（`PythonDependencyAdvisory[]`）。

---

## 声明式参数编译框架（`LaunchProvider`）

通过 `LaunchProvider` 声明参数、分组、预设与跨字段规则后，宿主会用同一套定义同时驱动配置表单校验与启动 CLI / 环境变量生成，无需手写冗长的 argv 拼接代码。

```ts
import type { LaunchProvider } from '@syncshio/kano-plugin-sdk'

const launchProvider: LaunchProvider = {
  entry: { type: 'python', script: 'main.py' },
  persistentParams: ['modelDir'],
  startOptions: [{ id: 'cpu-once', label: '本次使用 CPU 启动', params: { device: 'cpu' } }],
  groups: [
    { id: 'general', label: '常规', order: 1 },
    { id: 'memory', label: '内存与缓存', order: 2 }
  ],
  params: [
    {
      id: 'cache',
      label: '缓存策略',
      type: 'select',
      group: 'memory',
      default: 'ram',
      options: [
        { value: 'off', label: '禁用', cli: '--cache-none' },
        {
          value: 'ram',
          label: '内存缓存',
          cli: { arg: '--cache-ram', format: 'values', values: [{ param: 'reserve' }] }
        }
      ]
    },
    {
      id: 'reserve',
      label: '预留内存 (GB)',
      type: 'number',
      group: 'memory',
      default: 0,
      min: 0,
      integer: true,
      showWhen: { param: 'cache', equals: 'ram' }
    },
    { id: 'extra', label: '额外启动参数', type: 'text', group: 'general', default: '' }
  ],
  rules: [
    {
      id: 'reserve-too-high',
      when: {
        and: [
          { param: 'cache', equals: 'ram' },
          { param: 'reserve', equals: 0 }
        ]
      },
      severity: 'warning',
      message: '未设置预留内存，建议至少保留 2 GB。',
      params: ['cache', 'reserve']
    }
  ],
  extraArgs: { param: 'extra', target: 'argv' }
}
```

### `LaunchProvider` 关键字段

| 字段                    | 说明                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------- |
| `groups`                | 参数分组定义（`id`、`label`、`icon?`、`description?`、`order?`、`collapsed?`）                            |
| `params`                | 参数定义数组（`ParamDefinition[]`），支持 `boolean`、`string`、`number`、`select`、`path`、`text`、`port` |
| `presets`               | 启动预设列表（`LaunchPreset[]`），支持按条件控制 `available` / `showWhen`                                 |
| `persistentParams`      | 切换或重置启动预设时保持不被覆盖的参数 ID 列表                                                            |
| `startOptions`          | 一次性启动覆盖项（仅对当次启动生效，不改写已保存配置）                                                    |
| `rules`                 | 跨字段校验规则（`ParamRule[]`），当 `when` 条件为真时报告 `'error'` 或 `'warning'`                        |
| `extraArgs`             | 统一将自由文本参数注入 `argv` 或指定环境变量（`{ env: 'COMMANDLINE_ARGS' }`）                             |
| `ownedArgs`             | 补充声明由回调函数或 `bindings` 产出的受管 CLI 标志（声明式参数涉及的标志会自动归属）                     |
| `resolveParams(ctx)`    | 依据上下文对有效参数值做运行时覆盖，不修改用户保存值                                                      |
| `bindings(ctx)`         | 批量产出额外的结构化 `CliArgument[]` 与 `env` 映射                                                        |
| `getWebViewUrl(params)` | 根据当前参数动态计算 WebUI 地址                                                                           |
| `detectFork(repo)`      | 根据 `GitInfo` 识别分支/派生版本标识，供 `ParamAvailability` 的 `forks` 条件使用                          |
| `strategy`              | 自定义 `LaunchStrategy`（设备选择、预检、诊断动作执行与自定义编译）                                       |

### 参数默认值、CLI 与环境变量映射

- **可选与整数校验**：可选数值/选择/布尔字段使用 `optional: true` 配合空字符串默认值（显式 `0` 会保留）；整数校验使用 `integer: true`，`step` 仅控制输入控件步长。
- **动态默认函数**：`defaultFn(ctx)` 可通过 `ctx.getParam()` 读取其他参数；同一上下文内只求值一次，循环引用会报错。
- **`CliArgument` 格式**：
  - `format`: `'flag'` | `'value'` | `'equals'` | `'values'` | `'repeat'`
  - `when`: `'always'` | `'truthy'` | `'changed'` | `'set'`
  - `values`: 多值列表，每一项可引用 `{ param, optional? }` 或字面量 `{ literal }`
  - `split` / `join`: 支持按 `'lines'` / `'whitespace'` / `'comma'` 拆分或自定义连接符
  - `resolvePath`: 自动按应用目录解析相对路径
  - `falseArg`: 布尔开关关闭时输出的反向标志
- **`EnvMapping`**：支持环境变量名字符串、结构化 `{ name, format?: 'value' | 'boolean' | 'path', when?, transform? }` 或自定义函数 `(value, ctx) => Record<string, string>`。
- **`ParamAvailability`**：除静态条件外，支持按 `feature`（`FeatureDetector`）、`forks`、`version` / `minVersion` / `maxVersion` / `minCommit` / `maxCommit`、`os`、`gpuVendor`、`backend`、`minMemoryMB`、`backendFeature`、布尔组合（`and`/`or`/`not`）或异步函数控制参数与预设可用性。

### SDK 导出的参数工具纯函数

| 函数                                        | 说明                                                          |
| ------------------------------------------- | ------------------------------------------------------------- |
| `isParamSet(value)`                         | 判断参数值是否已填写（排除 `undefined`、`null` 与空白字符串） |
| `evaluateParamCondition(condition, params)` | 计算 `ParamCondition` 表达式结果                              |
| `validateParamValue(param, value, ctx?)`    | 按参数定义校验单个值并返回错误消息或 `null`                   |
| `validateParamRules(provider, params)`      | 执行所有 `ParamRule` 并返回命中的 `ParamIssue[]`              |
| `getManagedCliFlags(provider)`              | 汇总声明式参数、选项及 `ownedArgs` 中所有受管 CLI 标志        |

---

## 启动策略、诊断动作与启动管道

### `LaunchStrategy`

用于需要深度定制设备选择、启动编译或预检修复的应用插件：

- `requirements`: 声明启动规划前需要采集的事实（`{ repo?, pythonRuntime?, backendSelection? }`）
- `resolveSelection(facts, api)`: 选择目标加速后端与 GPU（`LaunchBackendKind`: `'cuda' | 'hip' | 'zluda' | 'directml' | 'level-zero' | 'mps' | 'cpu'`）
- `compile(facts, api)`: 自定义编译命令与参数（通常可调用 `api.launch.compileLaunchProvider(facts, provider, customize?)` 复用标准编译逻辑）
- `preflight(facts, api)`: 返回 `LaunchCheckResult[]` 诊断项，可附带标准或自定义修复动作
- `executeCheckAction(facts, check, action, api)`: 响应诊断项上的自定义动作按钮

#### 标准诊断动作常量（`LAUNCH_CHECK_ACTION_IDS`）

预检诊断项的 `actions` 可直接引用以下标准动作 ID，由宿主自动执行对应引导或修复：

- `RefreshHostCapabilities`（`'refresh-host-capabilities'`）
- `OpenPythonSettings`（`'open-python-settings'`）
- `OpenLaunchSettings`（`'open-launch-settings'`）
- `OpenVersionManagement`（`'open-version-management'`）
- `OpenExtensionManagement`（`'open-extension-management'`）
- `ApplyLaunchParam`（`'apply-launch-param'`，需 `payload: { paramId, value }`）
- `ApplyBackendSelection`（`'apply-backend-selection'`，需 `payload: { backend, gpuId?, gpuOrdinal? }`）
- `OpenUrl`（`'open-url'`，需 `payload: { url }`）

### 有序启动参与者（`PluginLaunchParticipant`）

任何插件（包括非应用插件）均可通过 `definePlugin({ launchParticipants: [...] })` 或 `api.contribute.launchParticipant(...)` 介入启动生命周期的各个阶段：

```ts
const owner = api.meta.getPluginId()

api.contribute.launchParticipant({
  id: 'custom-hook',
  order: 50,
  filter: { pluginIds: [owner] }, // 省略 filter 或匹配其他插件时需声明 permissions.launchPipeline: true
  async collectFacts(ctx) {
    /* 补充采集事实 */
  },
  async afterCompile(ctx, draft) {
    /* 检查或调整编译草稿 */
  },
  async prepareEnvironment(ctx) {
    // 仅 mode === 'start' 时触发一次；返回 { recompile: true } 可触发重编译
  },
  async preflight(ctx) {
    return []
  },
  async beforeSpawn(ctx, execution) {
    ctx.log(owner, `即将启动进程：${execution.command}`)
  },
  onProcessLog(ctx, event) {
    /* 监听进程输出 */
  },
  async awaitReadiness(ctx) {
    /* 自定义就绪等待，可返回 { webUrl } */
  }
})
```

> `ctx` 为 `LaunchRunContext`，携带 `runId`、`appId`、`mode`（`'plan-only' | 'start'`）、`signal`、`facts`、`checks`、`dependencies`、`api`、`addCheck()` 与 `log()`。启动策略及各类 provider 回调的最后一个参数均为调用方插件的 `PluginApi`，请将收到的 `api` 传递至需要访问资源的子模块。
