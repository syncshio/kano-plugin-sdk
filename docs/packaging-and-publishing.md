# 构建、调试与发布规范

Kano 客户端在生产环境中直接加载预构建的插件产物，在开发者模式下同时支持连接本地 Vite DevServer（HMR 热更新）、链接任意本地源码产物目录，以及导入本地 `.tgz` 测试归档。

## 推荐项目结构

使用 `npm create @syncshio/kano-plugin@latest my-plugin` 生成的标准结构如下：

```text
my-plugin/
├── package.json
├── plugin.json
├── vite.config.ts
├── tailwind.config.js
├── vitest.config.ts
├── src/
│   ├── entry.ts
│   ├── style.css
│   ├── ToolPage.vue
│   └── ToolPage.test.ts
└── dist/               # kano-plugin build 生成
    ├── entry.js
    └── style.css
```

## `package.json` 要求

```json
{
  "name": "kano-plugin-example",
  "version": "1.0.0",
  "description": "Kano 示例插件",
  "type": "module",
  "keywords": ["kano-plugin"],
  "files": ["plugin.json", "dist"],
  "kano": {
    "manifest": "plugin.json"
  },
  "scripts": {
    "dev": "kano-plugin dev",
    "build": "kano-plugin build",
    "check": "kano-plugin check",
    "pack": "kano-plugin pack",
    "typecheck": "vue-tsc --noEmit",
    "test": "vitest run"
  },
  "peerDependencies": {
    "vue": "^3.4.0"
  },
  "devDependencies": {
    "@syncshio/kano-plugin-sdk": "^1.3.0",
    "@vitejs/plugin-vue": "^6.0.9",
    "autoprefixer": "^10.4.19",
    "postcss": "^8.4.39",
    "tailwindcss": "^3.4.4",
    "typescript": "^5.9.3",
    "vite": "^8.3.1",
    "vitest": "^5.0.2",
    "vue": "^3.5.42",
    "vue-tsc": "^3.3.11"
  }
}
```

### 必须遵守的包约束（`kano-plugin check` 自动检查）

1. **版本号一致**：`package.json` 与 `plugin.json` 的 `version` 必须一致，且正式构建/发布时为严格 `major.minor.patch` 稳定版本。
2. **禁止运行时依赖**：`dependencies` 和 `optionalDependencies` 必须省略或为空；需要随插件分发的纯前端工具库请放入 `devDependencies`，由 Vite 打包进 `dist/`。
3. **`peerDependencies` 限制**：仅允许声明 `vue`（运行时由 Kano 宿主共享提供）。
4. **样式声明对齐**：若构建产物生成了 CSS 文件，`plugin.json` 的 `runtime.style` 必须声明对应路径（如 `./dist/style.css`）；`kanoPlugin()` 会在构建期自动对齐文件名并在漏配时直接给出修复配置片段。

---

## Vite 与 Tailwind 配置

使用 `@syncshio/kano-plugin-sdk/vite` 提供的 `kanoPlugin()`，无需手写 `rollupOptions` / `rolldownOptions`、外部模块排除或 CSS 重命名规则：

```ts
// vite.config.ts
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { kanoPlugin } from '@syncshio/kano-plugin-sdk/vite'

export default defineConfig({
  plugins: [vue(), kanoPlugin()]
})
```

若目录下存在 `tailwind.config.js` 且未单独编写 `postcss.config.*`，`kanoPlugin()` 会自动挂载 Tailwind CSS 与 Autoprefixer：

```js
// tailwind.config.js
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

---

## 本地调试、热重载与内置插件开发台

1. 打开已安装的 Kano 客户端，进入 **设置 → 桌面客户端**，开启 **插件开发者模式**。
2. 在插件项目根目录执行：
   ```bash
   npx kano-plugin dev
   ```
   CLI 会自动读取本机 `~/.kano/client/dev-bridge.json` 与运行中的 Kano 客户端完成握手挂载，并将 `api.logger` 日志实时回传至终端。
3. 也可在 Kano 客户端的 **市场 → 插件扩展 → 开发调试** 栏中手动操作：
   - **连接 DevServer**：输入本地 Vite DevServer 地址；
   - **链接本地目录**：直接选择任意位置的插件项目目录（主进程自动 `fs.watch` 监听 `dist/` 与 `plugin.json` 改动并防抖热重载，无需手动拷贝目录）；
   - **导入 `.tgz` 测试包**：模拟真实社区发布包的解包、权限与清单校验。
4. **Shadow Override（同名开发接管）**：fork 调试官方开源插件或已安装插件时，**无需修改 `plugin.json` 中的 `id`**。挂载同 ID 开发插件会自动挂起托管版本并显示 `开发接管中`，完整复用原实例、配置与存储；停止或移除开发会话后自动恢复原托管版本。
5. **插件开发台（Plugin Dev Console）**：开启开发者模式后，点击顶栏终端图标或按 `Ctrl+Shift+Y` 打开底部/右侧可停靠的「插件开发台」：
   - 查看实时 `debug / info / warn / error` 插件日志；
   - 查看清单校验错误、协议资源缺失（`kano-plugin:`）与缺失权限拦截，并一键复制对应的 `plugin.json` 修复片段；
   - 查看经 SourceMap 还原到源码行列的插件异常调用栈与代码上下文片段（宿主内部帧已自动过滤）；
   - 开发模式下组件渲染报错仅局部冻结当前槽位/页面，修改源码保存后自动恢复，不会触发连续错误熔断停用。

---

## 编写插件单元测试

通过 `@syncshio/kano-plugin-sdk/testing` 可在纯 Node 环境下直接挂载使用了 `/host` 共享组件与 `PluginApi` 的 Vue 组件，无需手写冗长的 `vi.mock`：

```ts
import { afterEach, expect, it } from 'vitest'
import {
  button,
  cleanupMountedPluginComponents,
  click,
  createMockPluginApi,
  mountPluginComponent
} from '@syncshio/kano-plugin-sdk/testing'
import MyPanel from './MyPanel.vue'

afterEach(() => cleanupMountedPluginComponents())

it('clicks action button and emits toast', async () => {
  const mock = createMockPluginApi({ pluginId: 'my-plugin' })
  const { root } = mountPluginComponent(MyPanel, { api: mock.api })
  await click(button(root, '立即同步'))
  expect(mock.toasts[0]?.title).toContain('同步完成')
})
```

---

## 预检、打包与发布

```bash
npx kano-plugin check --dist  # 校验清单、依赖约束与构建产物大小/文件数上限
npx kano-plugin pack          # 构建并生成符合市场规范的 .tgz 归档供本地导入测试
npm publish --access public   # 发布至公开 npm Registry
```
