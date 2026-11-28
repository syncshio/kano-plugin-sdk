# 清单、权限与版本兼容

每个 Kano 插件根目录都必须包含 `plugin.json` 清单文件。宿主依据清单完成插件身份识别、引擎兼容性校验、能力权限检查、插件设置界面渲染以及运行时模块加载。

## `plugin.json` 完整示例

```json
{
  "$schema": "./node_modules/@syncshio/kano-plugin-sdk/src/schemas/plugin-manifest.schema.json",
  "manifestVersion": 1,
  "id": "example-plugin",
  "name": "Example Plugin",
  "version": "1.0.0",
  "description": "插件简介，展示在插件中心与详情页中",
  "author": "Author Name",
  "homepage": "https://example.com/example-plugin",
  "keywords": ["kano-plugin", "example"],
  "engines": {
    "kano": "^1.0.4",
    "pluginSdk": "^1.3.0"
  },
  "runtime": {
    "entry": "./dist/entry.js",
    "style": "./dist/style.css"
  },
  "permissions": {
    "storage": true,
    "gallery": true,
    "fs": ["read", "write"],
    "http": true,
    "git": true,
    "python": true,
    "shell": ["openExternal", "openFolder", "showItemInFolder"],
    "network": ["https://api.example.com"],
    "systemMetrics": true,
    "launchPipeline": true
  },
  "settings": [
    {
      "id": "enableFeature",
      "label": "启用增强功能",
      "type": "boolean",
      "default": true
    }
  ]
}
```

### 顶层字段表

| 字段              | 类型                        | 必填 | 说明                                                                                                 |
| ----------------- | --------------------------- | ---- | ---------------------------------------------------------------------------------------------------- |
| `$schema`         | `string`                    | 否   | JSON Schema 引用路径，用于编辑器自动补全与静态校验                                                   |
| `manifestVersion` | `1`                         | 是   | 清单格式版本，当前固定为整数 `1`                                                                     |
| `id`              | `string`                    | 是   | 插件唯一标识，匹配 `^[a-z0-9][a-z0-9-]*$`（小写字母、数字和连字符）                                  |
| `name`            | `string`                    | 是   | 面向用户的插件展示名称，非空字符串                                                                   |
| `version`         | `string`                    | 是   | 插件版本；发布到插件市场时必须为 `major.minor.patch` 稳定版本，且与 `package.json` 的 `version` 一致 |
| `description`     | `string`                    | 否   | 简短功能描述                                                                                         |
| `author`          | `string`                    | 否   | 作者名称                                                                                             |
| `homepage`        | `string`                    | 否   | 项目主页链接                                                                                         |
| `keywords`        | `string[]`                  | 否   | 搜索与分类关键词；参与市场发现需包含 `"kano-plugin"`（在 `package.json` 中亦需声明）                 |
| `runtime`         | `PluginRuntimeManifest`     | 是   | 运行时入口与样式配置                                                                                 |
| `engines`         | `PluginEnginesManifest`     | 否   | 宿主 Kano 与 SDK 的兼容版本范围，强烈建议显式声明                                                    |
| `permissions`     | `PluginPermissionsManifest` | 否   | 插件申请的语义化能力权限                                                                             |
| `settings`        | `ParamDefinition[]`         | 否   | 声明式插件设置项，由宿主自动渲染设置界面                                                             |

> 清单 Schema 启用了 `additionalProperties: false`，顶层及各子对象中**不允许**出现未定义的额外字段。

### `runtime` 配置

| 字段    | 类型     | 必填 | 说明                                                                     |
| ------- | -------- | ---- | ------------------------------------------------------------------------ |
| `entry` | `string` | 是   | 构建后的 ESM 入口文件相对路径（如 `./dist/entry.js` 或 `dist/entry.js`） |
| `style` | `string` | 否   | 可选的 CSS 样式文件相对路径；插件激活时加载，停用或更新时自动清理        |

### `engines` 版本约束

| 字段        | 类型     | 说明                                                                       |
| ----------- | -------- | -------------------------------------------------------------------------- |
| `kano`      | `string` | 要求的 Kano 客户端版本范围，例如 `"^1.0.3"`                                |
| `pluginSdk` | `string` | 要求的 `@syncshio/kano-plugin-sdk` 版本范围，例如 `"^1.0.0"` 或 `"^1.1.0"` |

- 使用 SDK 1.1 新增能力（如 `api.http.postForm`、`api.http.websocket`、`api.git`、`api.python`、`home:sections` 插槽、`OutputGallery.openFile` 等）的插件，应声明 `"pluginSdk": "^1.1.0"`。
- 版本范围语法支持 `^`、`~`、比较符（`>`、`>=`、`=`、`<=`、`<`）、通配符（`*`、`x`、`1.x`、`1.2.x`）、空格与逻辑（`>=1.0.0 <2.0.0`）和 `||` 或逻辑。

## 权限模型（`permissions`）

插件必须在清单中显式声明所需能力。Kano 插件中心会向用户披露声明的用途，并在运行时按权限校验各 API 门面的调用。

| 权限字段         | 允许值                                                        | 对应 API 与用途                                                                                                              |
| ---------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `fs`             | `Array<'read' \| 'write'>`                                    | 控制 `api.fs` 对当前执行端文件系统的访问（方法映射见下）                                                                     |
| `http`           | `boolean`                                                     | 控制 `api.http` 发起 HTTP、表单上传、流式响应与 WebSocket 连接                                                               |
| `git`            | `boolean`                                                     | 控制 `api.git` 查询与操作执行端 Git 仓库                                                                                     |
| `python`         | `boolean`                                                     | 控制 `api.python` 探测 Python、导出冻结列表、查询已安装包与同步依赖                                                          |
| `network`        | `string[]`                                                    | 精确 HTTPS 来源列表（匹配 `^https://[^/]+$`，不含路径与尾部斜杠），用于 `ModelMarketProvider` 经由 `context.http` 发起的请求 |
| `shell`          | `Array<'openExternal' \| 'openFolder' \| 'showItemInFolder'>` | 控制 `api.shell` 对应方法以及声明式 `PluginAppAction` 的 `url`（需 `openExternal`）和 `folder`（需 `showItemInFolder`）跳转  |
| `storage`        | `boolean`                                                     | 控制 `api.storage` 插件持久化键值存储（`api.settings` 不依赖此权限）                                                         |
| `systemMetrics`  | `boolean`                                                     | 控制 `api.system` 读取与订阅当前执行端 CPU、内存与 GPU 硬件状态                                                              |
| `gallery`        | `boolean`                                                     | 控制 `api.gallery` 访问执行端 SQLite 媒体索引、多维筛选、收藏/标签与批量图库文件操作（需 `pluginSdk: "^1.3.0"`）             |
| `launchPipeline` | `boolean`                                                     | 允许 `launchParticipant` 参与全局或其他插件的应用启动管道（仅处理本插件应用时无需此权限）                                    |

### `permissions.fs` 读写方法映射

- **需要 `'read'`**：`mediaFileUrl`、`readPngMetadata`、`downloadToLocal`、`readTextFile`、`listDir`、`exists`、`isDir`、`stat`、`readFile`、`fileContains`。
- **需要 `'write'`**：`mkdir`、`createFile`、`writeFile`、`saveTextFile`、`rename`、`trash`、`removeFile`、`removeDir`、`removeOldBinary`。

### 权限边界说明

- **能力声明与透明披露**：`permissions` 用于向用户清晰说明插件所需能力并在 SDK 门面层执行调用校验，不构成操作系统级强隔离沙箱。
- **遵循最小权限原则**：仅声明插件实际使用的能力；正式发布至插件市场的社区包仅允许调用公开语义化门面（`api.rpc` 在本地开发者模式下放行供实验联调并输出提示，但在市场社区包中会被拦截）。

## 声明式插件设置（`settings`）

当 `plugin.json` 声明了非空的 `settings` 数组时，Kano 插件中心会自动提供「插件设置」入口并渲染表单。

### 支持的字段属性

`settings` 项遵循静态 JSON 版 `ParamDefinition`：

| 属性                               | 类型                                                                                 | 必填            | 说明                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------ | --------------- | ---------------------------------------------------------------------------------------- |
| `id`                               | `string`                                                                             | 是              | 设置键名，同一插件内不可重复                                                             |
| `label`                            | `string`                                                                             | 是              | 展示标题                                                                                 |
| `type`                             | `'boolean' \| 'string' \| 'number' \| 'select' \| 'path' \| 'text' \| 'port'`        | 是              | 控件与校验类型                                                                           |
| `description`                      | `string`                                                                             | 否              | 辅助说明文本                                                                             |
| `default`                          | `unknown`                                                                            | 否              | 静态默认值，清单校验时会按 `type` 及约束检查其合法性                                     |
| `required`                         | `boolean`                                                                            | 否              | 是否必填                                                                                 |
| `optional`                         | `boolean`                                                                            | 否              | 是否允许数值、选择或布尔项留空                                                           |
| `options`                          | `Array<{ value: string \| boolean \| number; label: string; description?: string }>` | `select` 时必填 | 下拉选项列表                                                                             |
| `pathKind`                         | `'file' \| 'directory'`                                                              | 否              | `path` 类型的选择器模式，默认 `'directory'`                                              |
| `fileFilters`                      | `Array<{ name: string; extensions: string[] }>`                                      | 否              | `pathKind: 'file'` 时的扩展名筛选（扩展名**不带点**，如 `["json", "yaml"]`）             |
| `min` / `max` / `step` / `integer` | `number` / `boolean`                                                                 | 否              | 数值与端口范围、输入步长及整数约束                                                       |
| `order`                            | `number`                                                                             | 否              | 展示排序                                                                                 |
| `placeholder`                      | `string`                                                                             | 否              | 输入占位符                                                                               |
| `warning`                          | `string`                                                                             | 否              | 字段级提醒信息                                                                           |
| `showWhen`                         | `ParamCondition`                                                                     | 否              | 条件显隐规则，支持 `equals`、`notEquals`、`in`、`truthy`、`set` 及 `and`/`or`/`not` 组合 |

### 读写与订阅行为

- 清单声明 `settings` 后，插件自动拥有对这些键的 `api.settings` 读写权限，**无需额外声明 `permissions.storage`**。
- 读取未保存过的键时自动返回清单中的 `default` 值。
- 用户在设置界面保存后，宿主会一次性保存所有已编辑且当前可见的字段，并向 `api.settings.onChange` 订阅者广播整份设置快照。

## 编程校验与版本工具

SDK 导出了一组与宿主行为一致的纯函数，适用于插件构建脚本与 CI 校验：

```ts
import {
  asRuntimePluginManifest,
  compareStableVersions,
  satisfiesVersionRange,
  validatePluginEngineCompatibility,
  validateRuntimePluginManifest
} from '@syncshio/kano-plugin-sdk'
import manifestSchema from '@syncshio/kano-plugin-sdk/schemas/plugin-manifest.schema.json' with { type: 'json' }

const rawManifest = JSON.parse(manifestJsonText)

// 1. 校验清单结构、字段约束与 settings 默认值
const result = validateRuntimePluginManifest(rawManifest)
if (!result.valid) {
  throw new Error(result.errors.join('\n'))
}
const manifest = asRuntimePluginManifest(rawManifest)

// 2. 校验引擎版本兼容性
const compat = validatePluginEngineCompatibility(manifest.engines, {
  kano: '1.0.3',
  pluginSdk: '1.1.0'
})
if (!compat.compatible) {
  console.error(compat.errors)
}

// 3. 通用版本工具
satisfiesVersionRange('1.1.0', '^1.0.0') // true
compareStableVersions('1.1.0', '1.0.9') // 1
```

| 函数                                                   | 签名                                                                                                      | 说明                                                                                                         |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `validateRuntimePluginManifest(manifest)`              | `(manifest: unknown) => ValidationResult`                                                                 | 按 `plugin-manifest.schema.json` 校验清单，并检查 `settings` 的 ID 唯一性、`select` 选项完整性与默认值合法性 |
| `asRuntimePluginManifest(data)`                        | `(data: unknown) => PluginManifest`                                                                       | 类型断言辅助函数（应在校验通过后使用）                                                                       |
| `validatePluginEngineCompatibility(engines, versions)` | `(engines: PluginEnginesManifest \| undefined, versions: RuntimeVersionSet) => EngineCompatibilityResult` | 检查 `engines.kano` 和 `engines.pluginSdk` 是否兼容目标运行时                                                |
| `satisfiesVersionRange(version, range)`                | `(versionValue: string, range: string) => boolean`                                                        | 判断版本号是否满足范围表达式                                                                                 |
| `compareStableVersions(left, right)`                   | `(left: string, right: string) => number`                                                                 | 比较两个严格 `major.minor.patch` 稳定版本，返回 `-1` / `0` / `1`；非稳定格式会抛出错误                       |
