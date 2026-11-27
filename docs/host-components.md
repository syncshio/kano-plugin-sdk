# 宿主共享组件与工具函数

通过子路径 `@syncshio/kano-plugin-sdk/host`，插件可以直接复用 Kano 提供的 38 个共享 Vue 组件与 8 个纯工具函数，保持界面视觉风格、主题色、无障碍焦点与交互习惯与宿主完全一致。

## 使用前提

1. **构建配置必须排除 external**：在 Vite / Rollup / esbuild 配置中，必须同时将 `vue` 和 `@syncshio/kano-plugin-sdk/host` 设为 `external`，运行时由 Kano 宿主注入。
2. **仅导入所需的组件和函数**：

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, FormField, InputText, PageHeader, PageShell } from '@syncshio/kano-plugin-sdk/host'

const keyword = ref('')
</script>

<template>
  <PageShell max-width="standard">
    <PageHeader title="示例页面" help="可与宿主保持统一间距和主题风格" />
    <FormField label="关键词" help="用于过滤下方数据">
      <template #default="{ id, describedBy, invalid }">
        <InputText
          :id="id"
          v-model="keyword"
          :aria-describedby="describedBy"
          :invalid="invalid"
          placeholder="输入关键词"
        />
      </template>
    </FormField>
    <Button label="查询" icon="i-lucide-search" />
  </PageShell>
</template>
```

---

## 共享 Vue 组件（38 个）

### 页面布局与区块容器（6 个）

| 组件              | 关键 Props                                                                            | 用途                                      |
| ----------------- | ------------------------------------------------------------------------------------- | ----------------------------------------- |
| `PageShell`       | `title?`, `help?`, `maxWidth?: 'prose' \| 'standard' \| 'fluid'`, `padded?`           | 页面根容器，统一最大宽度与内边距          |
| `PageHeader`      | `title`, `level?: 1..6`, `help?`                                                      | 页面标题栏，支持副标题/帮助提示与操作插槽 |
| `SettingsSection` | `title`, `icon?`, `collapsible?`, `collapsed?`, `count?`, `help?`                     | 设置与配置分区卡片                        |
| `Disclosure`      | `title`, `badge?`, `defaultOpen?`, `open?`, `variant?: 'card' \| 'flush' \| 'subtle'` | 折叠面板（适合渐进披露技术细节）          |
| `InspectorDrawer` | `visible?`, `modal?`, `title`, `subtitle?`, `widthClass?`, `@after-hide`              | 右侧详情检查抽屉                          |
| `BreadcrumbBar`   | `items: readonly HostBreadcrumb[]`, `label?`, `disabled?`, `@navigate`                | 路径面包屑导航栏                          |

### 筛选与分段导航（3 个）

| 组件               | 关键 Props                                                                                                | 用途             |
| ------------------ | --------------------------------------------------------------------------------------------------------- | ---------------- |
| `FilterBar`        | 无必需 prop（通过默认插槽组织筛选项）                                                                     | 筛选工具栏容器   |
| `FilterChip`       | `active?`, `label`, `count?`, `icon?`, `size?: 'xs' \| 'sm'`, `disabled?`, `@click`                       | 筛选标签芯片     |
| `SegmentedControl` | `modelValue`, `options`, `label`, `size?: 'xs' \| 'sm'`, `variant?: 'segmented' \| 'inline'`, `disabled?` | 分段单选切换控件 |

### 数据展示与状态反馈（11 个）

| 组件               | 关键 Props / Slots                                                                                                                                                                          | 用途                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `DataList`         | 默认插槽                                                                                                                                                                                    | 统一列表容器                                     |
| `DataRow`          | `actionsOpen?`, `alwaysShowActions?`                                                                                                                                                        | 列表单行，支持悬浮或常驻操作区                   |
| `CapacityMeter`    | `label`, `percent`, `description`                                                                                                                                                           | 容量/用量进度条（如显存、内存、磁盘）            |
| `VirtualModelGrid` | `items`, `scrollElement?`, `minCardWidth?`, `aspectRatio?`, `compact?`, `compactRowHeight?`, `label?`, `active`, `loadingMore`, `hasMore`, `pageError`, `@load-more`；`#default="{ item }"` | 高性能虚拟滚动卡片网格，支持无限加载与高宽比控制 |
| `VirtualGrid`      | 与 `VirtualModelGrid` 完全相同                                                                                                                                                              | `VirtualModelGrid` 的通用语义别名                |
| `KanoBadge`        | `label`, `icon?`, `tone?: 'neutral' \| 'success' \| 'warning' \| 'danger' \| 'info'`, `variant?: 'subtle' \| 'outline' \| 'overlay'`, `size?: 'xs' \| 'sm'`                                 | 状态徽章                                         |
| `KanoIcon`         | `name`, `size?: 'xs' \| 'sm' \| 'md' \| 'lg'`, `label?`                                                                                                                                     | 统一图标渲染                                     |
| `EmptyState`       | `icon`, `title`, `description?`                                                                                                                                                             | 空数据占位视图                                   |
| `LoadingSpinner`   | `size?: 'sm' \| 'md' \| 'lg' \| 'xl'`, `color?`, `label?`                                                                                                                                   | 加载指示器                                       |
| `Skeleton`         | `width?`, `height?`, `rounded?: 'none' \| 'sm' \| 'md' \| 'lg' \| 'full'`, `shimmer?`                                                                                                       | 骨架占位块                                       |
| `SkeletonCard`     | `lines?`, `showAvatar?`, `showTitle?`, `cover?`, `decorative?`                                                                                                                              | 骨架卡片占位                                     |

### 表单、菜单与弹窗控件（18 个）

| 组件            | 关键 Props / 说明                                                                                                                                                                                        | 用途                           |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `FormField`     | `label`, `fieldId?`, `help?`, `hint?`, `error?`, `layout?: 'vertical' \| 'inline'`；作用域插槽提供 `{ id, describedBy, invalid }`                                                                        | 表单项标签、帮助提示与错误包装 |
| `SearchInput`   | `modelValue`, `size?: 'xs' \| 'sm' \| 'lg'`, `placeholder?`, `ariaLabel?`, `width?`, `disabled?`, `@clear`, `@submit`；暴露 `focus()` 方法                                                               | 带清除与回车提交的搜索框       |
| `InputText`     | `modelValue`, `id?`, `type?`, `invalid?`, `size?: 'small' \| 'large'`, `placeholder?`, `disabled?`                                                                                                       | 单行文本输入框                 |
| `Textarea`      | `modelValue`, `id?`, `invalid?`, `rows?`, `autoResize?`, `placeholder?`, `disabled?`                                                                                                                     | 多行文本输入框                 |
| `InputNumber`   | `modelValue`, `inputId?`, `min?`, `max?`, `step?`, `minFractionDigits?`, `maxFractionDigits?`, `useGrouping?`, `showButtons?`, `invalid?`, `size?`, `disabled?`                                          | 数值输入框                     |
| `Select`        | `modelValue`, `options`, `optionLabel?`, `optionValue?`, `filter?`, `placeholder?`, `invalid?`, `size?`, `disabled?`                                                                                     | 下拉选择器                     |
| `Checkbox`      | `modelValue`, `value?`, `binary?`, `indeterminate?`, `inputId?`, `disabled?`                                                                                                                             | 复选框                         |
| `ToggleSwitch`  | `modelValue`, `inputId?`, `disabled?`                                                                                                                                                                    | 布尔开关                       |
| `Button`        | `label?`, `icon?`, `iconPos?`, `badge?`, `badgeSeverity?`, `severity?`, `size?: 'small' \| 'large'`, `text?`, `outlined?`, `rounded?`, `unstyled?`, `loading?`, `disabled?`, `title?`, `type?`, `@click` | 按钮控件                       |
| `SplitButton`   | `label`, `items: readonly HostMenuItem[]`, `icon?`, `primaryDisabled?`, `disabled?`, `size?: 'xs' \| 'sm'`, `severity?`, `menuLabel?`, `@click`, `@select`                                               | 主操作 + 下拉菜单组合按钮      |
| `ActionMenu`    | `items: readonly HostMenuItem[]`, `label?`, `icon?`, `iconOnly?`, `text?`, `outlined?`, `disabled?`, `size?: 'xs' \| 'sm'`, `severity?`, `@select`                                                       | 下拉操作菜单按钮               |
| `ContextMenu`   | `items: readonly HostMenuItem[]`, `visible`, `position?: { x, y }`, `anchor?: HTMLElement \| null`, `label?`, `@select`, `@close`                                                                        | 右键或定位上下文菜单           |
| `CopyButton`    | `label`, `text?: string \| (() => string)`, `showLabel?`, `disabled?`                                                                                                                                    | 一键复制按钮                   |
| `InfoTooltip`   | `label`, `text`, `descriptionId?`                                                                                                                                                                        | 悬浮/点击说明提示图标          |
| `ProgressBar`   | `value?`, `showValue?`, `mode?: 'determinate' \| 'indeterminate'`                                                                                                                                        | 进度条                         |
| `ConfirmDialog` | `visible`, `title?`, `message`, `confirmText?`, `cancelText?`, `countdown?`, `loading?`, `type?: 'info' \| 'warning' \| 'danger'`, `@confirm`, `@cancel`                                                 | 内嵌确认对话框组件             |
| `Dialog`        | `visible?`, `header?`, `modal?`, `maximizable?`                                                                                                                                                          | 通用模态对话框（支持最大化）   |
| `Drawer`        | `visible?`, `position?: 'left' \| 'right' \| 'top' \| 'bottom' \| 'full'`, `header?`, `modal?`                                                                                                           | 通用侧边/底部抽屉              |

### 配套类型定义

```ts
export interface HostMenuItem {
  id: string
  label: string
  icon?: string
  disabled?: boolean
  danger?: boolean
  divider?: boolean
  shortcut?: string
  checked?: boolean
  children?: HostMenuItem[]
}

export interface HostBreadcrumb {
  label: string
  path: string
}
```

---

## 共享纯工具函数

以下 8 个 `LaunchHelpers` 工具函数既可从 `@syncshio/kano-plugin-sdk/host` 导入，也可在运行时通过 `api.launch.*` 访问：

| 函数                       | 签名                                                                                                                                    | 说明                                                                 |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `resolvePath`              | `(base: string, path: string) => string`                                                                                                | 将相对路径基于 `base` 解析为规范路径（兼容 Windows 与 POSIX 分隔符） |
| `isWindowsPlatform`        | `(platform?: string) => boolean`                                                                                                        | 判断给定平台字符串是否为 Windows                                     |
| `selectLaunchCapability`   | `(facts: Pick<LaunchFacts, 'capabilities' \| 'selection'>, selection?: LaunchSelection) => LaunchResolvedBackendCandidate \| undefined` | 从启动事实中解析当前选定的加速后端候选设备                           |
| `parseShellArgs`           | `(input: string) => { args: string[]; error?: string }`                                                                                 | 将命令行字符串解析为参数数组，引号未闭合等语法错误返回 `error`       |
| `getRuntimePackageVersion` | `(runtime: LaunchRuntimeFacts, ...names: string[]) => string \| undefined`                                                              | 按候选包名依次从运行时已安装包中查找版本号                           |
| `getPythonProbeDetails`    | `(probe?: PythonProbeResult) => Record<string, unknown> \| undefined`                                                                   | 提取成功的 Python 探针结构化详情                                     |
| `buildLocalWebviewUrl`     | `(options: { host?: unknown; port?: unknown; defaultHost?: string; defaultPort: number }) => string`                                    | 根据监听主机与端口构建规范的本机 WebUI 访问 URL                      |
| `createLaunchCheck`        | `(id, stage, passed, severity, message, suggestion?, actions?) => LaunchCheckResult`                                                    | 构造标准化的启动预检诊断结果对象                                     |
