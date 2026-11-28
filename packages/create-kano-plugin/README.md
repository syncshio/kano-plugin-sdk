# `@syncshio/create-kano-plugin`

官方 Kano 插件项目脚手架，一键生成包含 `@syncshio/kano-plugin-sdk`、`kanoPlugin()` Vite 构建与 DevServer 配置、Tailwind 主题预设、Vitest 组件测试、GitHub Actions CI/发布工作流与 `AGENTS.md` 的标准插件工程。

## 快速开始

```bash
# 交互式创建
npm create @syncshio/kano-plugin@latest my-plugin

# 非交互式指定模板（tool | app | model-market）
npm create @syncshio/kano-plugin@latest my-plugin -- --template tool --yes
```

## 模板说明

- **`tool`**：侧边栏工具页面 + 插件设置响应式同步 + 宿主共享组件示例。
- **`app`**：本地 AI 应用启动器 + 端口 WebView + 应用详情自定义标签页。
- **`model-market`**：远程/镜像模型市场检索与模型详情数据源插件。
