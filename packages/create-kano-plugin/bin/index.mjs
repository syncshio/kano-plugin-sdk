#!/usr/bin/env node
import { createInterface } from 'node:readline/promises'
import { basename, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { normalizePluginId, scaffoldPluginProject, SUPPORTED_TEMPLATES } from './lib.mjs'

function printUsage() {
  process.stdout.write(
    [
      'create-kano-plugin - 快速创建 Kano 插件项目',
      '',
      '用法:',
      '  npm create @syncshio/kano-plugin@latest [目录名] [选项]',
      '',
      '选项:',
      '  -t, --template <tool|app|model-market>  插件模板类型（默认: tool）',
      '  --id <plugin-id>                        插件唯一 ID（默认由目录名推导）',
      '  --name <display-name>                   插件显示名称',
      '  --package-name <npm-name>               npm 包名（默认: kano-plugin-<id>）',
      '  --author <author>                       作者名称',
      '  -y, --yes                               跳过交互提问并使用默认值',
      '  --force                                 允许写入非空目录',
      '  -h, --help                              显示帮助信息',
      ''
    ].join('\n')
  )
}

async function main() {
  const { values, positionals } = parseArgs({
    options: {
      template: { type: 'string', short: 't' },
      id: { type: 'string' },
      name: { type: 'string' },
      'package-name': { type: 'string' },
      author: { type: 'string' },
      yes: { type: 'boolean', short: 'y', default: false },
      force: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false }
    },
    allowPositionals: true
  })

  if (values.help) {
    printUsage()
    return
  }

  let dirInput = positionals[0]
  let template = values.template
  let id = values.id
  let name = values.name
  let packageName = values['package-name']
  let author = values.author

  const interactive = !values.yes && process.stdin.isTTY && process.stdout.isTTY
  if (interactive) {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    try {
      if (!dirInput) {
        const ans = (await rl.question('项目目录 (my-kano-plugin): ')).trim()
        dirInput = ans || 'my-kano-plugin'
      }
      if (!template) {
        const ans = (
          await rl.question(`选择模板 [${SUPPORTED_TEMPLATES.join(' / ')}] (tool): `)
        ).trim()
        template = ans || 'tool'
      }
      const defaultId = normalizePluginId(id ?? basename(resolve(dirInput)))
      if (!id) {
        const ans = (await rl.question(`插件 ID (${defaultId}): `)).trim()
        id = ans || defaultId
      }
      if (!name) {
        const ans = (await rl.question(`显示名称 (${id}): `)).trim()
        if (ans) name = ans
      }
      if (!packageName) {
        const defaultPkg = `kano-plugin-${normalizePluginId(id)}`
        const ans = (await rl.question(`npm 包名 (${defaultPkg}): `)).trim()
        packageName = ans || defaultPkg
      }
      if (!author) {
        const ans = (await rl.question('作者名称 (可选): ')).trim()
        if (ans) author = ans
      }
    } finally {
      rl.close()
    }
  }

  const targetDir = resolve(dirInput || 'my-kano-plugin')
  const created = await scaffoldPluginProject({
    targetDir,
    template: template || 'tool',
    id,
    name,
    packageName,
    author,
    force: Boolean(values.force)
  })

  process.stdout.write(
    [
      '',
      `✔ 已创建 Kano 插件项目: ${created.targetDir}`,
      `  模板: ${created.template} | ID: ${created.pluginId} | 包名: ${created.packageName}`,
      '',
      '下一步:',
      `  cd ${basename(created.targetDir)}`,
      '  npm install',
      '  npm run dev      # 在 Kano 客户端开启「插件开发者模式」后自动热更新挂载',
      ''
    ].join('\n')
  )
}

main().catch((error) => {
  process.stderr.write(
    `[create-kano-plugin] ${error instanceof Error ? error.message : String(error)}\n`
  )
  process.exit(1)
})
