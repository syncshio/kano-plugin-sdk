# 构建、调试与发布规范

Kano 客户端直接加载预构建的插件产物，不会在用户设备上安装依赖或执行源码编译。本指南说明如何组织插件包结构、配置构建工具、本地调试以及通过 npm Registry 分发插件。

## 插件包目录结构

发布或本地加载的插件包根目录结构示例如下：

```text
my-plugin/
├── package.json
├── plugin.json
└── dist/
    ├── entry.js        # 对应 plugin.json 中的 runtime.entry
    ├── style.css       # 可选，对应 plugin.json 中的 runtime.style
    └── assets/         # 可选，相对引用的 chunk、图标、图片或字体
```

## `package.json` 要求

```json
{
  "name": "kano-plugin-example",
  "version": "1.0.0",
  "description": "Kano 示例插件",
  "type": "module",
  "keywords": ["kano-plugin"],
  "files": ["plugin.json", "dist", "README.md"],
  "peerDependencies": {
    "vue": "^3.4.0"
  },
  "devDependencies": {
    "@syncshio/kano-plugin-sdk": "^1.1.0",
    "@vitejs/plugin-vue": "^6.0.0",
    "typescript": "^5.9.0",
    "vite": "^8.0.0",
    "vue": "^3.4.30"
  },
  "scripts": {
    "build": "vite build --config vite.config.mjs",
    "typecheck": "vue-tsc --noEmit -p tsconfig.json"
  }
}
```

### 必须遵守的包约束

1. **版本号一致**：`package.json` 中的 `version` 必须与 `plugin.json` 中的 `version` 完全一致，且发布到插件市场时必须为标准 `major.minor.patch` 稳定版本（不支持预发布标签）。
2. **禁止声明运行时依赖**：`dependencies` 和 `optionalDependencies` 必须为空（或省略）；除 `vue` 与 `@syncshio/kano-plugin-sdk/host` 外，插件使用的所有第三方库都必须在构建阶段打包进 `dist/`。
3. **`peerDependencies` 限制**：仅允许声明 `vue`（用于与宿主共享 Vue 运行时），包含其他条目的包将被拒绝加载。
4. **市场检索关键词**：`package.json` 与 `plugin.json` 的 `keywords` 中均应包含 `"kano-plugin"`，以便在插件市场中被搜索发现。
5. **不执行安装脚本**：客户端安装插件时不会运行 `preinstall` / `install` / `postinstall` 等 npm 生命周期脚本。
6. **归档文件规范**：分发包内仅允许普通文件，不得包含符号链接、特殊文件、重复路径或路径穿越。

---

## Vite 构建配置建议

```js
// vite.config.mjs
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const root = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  root,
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
      entry: resolve(root, 'src/entry.ts'),
      formats: ['es'],
      fileName: () => 'entry.js'
    },
    rollupOptions: {
      external: ['vue', '@syncshio/kano-plugin-sdk/host'],
      output: {
        assetFileNames: (assetInfo) =>
          assetInfo.names?.some((name) => name.endsWith('.css')) ? 'style.css' : '[name][extname]'
      }
    }
  }
})
```

> 若使用基于 Rolldown 的 Vite 版本，请按对应配置使用 `rolldownOptions`（或在打包后确认产物为标准 ESM，且保留了对 `vue` 与 `@syncshio/kano-plugin-sdk/host` 的裸模块导入）。

### 样式与相对资源引用

- **样式文件**：若构建产物生成了 CSS，务必在 `plugin.json` 的 `runtime.style` 中声明对应的相对路径（如 `./dist/style.css`）。宿主会在插件激活时加载样式，并在停用或升级时自动移除。
- **动态分块与静态资源**：入口模块支持使用标准相对路径加载额外 chunk 或资源，例如：

```ts
const panelModule = await import('./panels/status.js')
const iconUrl = new URL('./assets/logo.svg', import.meta.url).href
```

只需确保这些相对文件均被包含在最终分发包内即可。

---

## 本地调试

1. 运行 `npm run typecheck` 和 `npm run build`，确保生成了完整的 `dist/` 产物，且 `plugin.json` 能通过 `validateRuntimePluginManifest()` 校验。
2. 在 Kano 客户端中打开插件扩展的「本地开发目录插件」入口，将构建好的插件目录（包含 `package.json`、`plugin.json`、`dist/`）放入本地开发插件目录即可加载调试。
3. 注意本地开发目录插件的 `id` 不能与已经通过市场安装的同 ID 托管插件冲突；调试官方或已有插件的修改版时，建议先调整为独立的开发 ID。

---

## 发布与版本升级

Kano 插件市场直接通过公开 npm Registry 分发社区插件：

1. 在发布前确认：
   - `package.json` 与 `plugin.json` 的 `version` 已同步递增为未发布过的稳定版本号（npm 永久占用已发布过的包名与版本组合，即使撤回也无法复用）；
   - 若使用了新版本 SDK 能力，已同步更新 `plugin.json` 中的 `engines.pluginSdk` 最低兼容版本；
   - 运行 `npm pack --dry-run` 确认归档仅包含 `package.json`、`plugin.json`、`dist/` 等必要文件，未误打包 `src/` 或密钥文件。
2. 执行标准 npm 发布：

```bash
npm publish --access public
```

### 版本递增建议

| 变更类型                         | 版本调整                                 | 示例              |
| -------------------------------- | ---------------------------------------- | ----------------- |
| 日常缺陷修复、小幅体验改进       | 递增 `PATCH`                             | `1.0.0` → `1.0.1` |
| 新增重要能力或向下兼容的功能扩展 | 递增 `MINOR` 并将 `PATCH` 归零           | `1.0.1` → `1.1.0` |
| 不兼容的重大变更                 | 递增 `MAJOR` 并将 `MINOR` / `PATCH` 归零 | `1.1.0` → `2.0.0` |

> 客户端在更新同包名插件时仅接受更高的稳定版本（按 `compareStableVersions` 比较）。
