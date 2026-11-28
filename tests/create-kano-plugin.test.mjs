import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { checkPluginProject } from '../dist/vite.js'
import {
  scaffoldPluginProject,
  SUPPORTED_TEMPLATES
} from '../packages/create-kano-plugin/bin/lib.mjs'

test('scaffolds all 3 plugin templates and passes checkPluginProject validation', async () => {
  const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'kano-create-scaffold-'))
  try {
    for (const template of SUPPORTED_TEMPLATES) {
      const targetDir = path.join(tmpRoot, `demo-${template}`)
      const result = await scaffoldPluginProject({
        targetDir,
        template,
        author: 'Test Author'
      })
      assert.equal(result.template, template)
      assert.equal(result.pluginId, `demo-${template}`)
      assert.equal(existsSync(path.join(targetDir, 'plugin.json')), true)
      assert.equal(existsSync(path.join(targetDir, 'package.json')), true)
      assert.equal(existsSync(path.join(targetDir, 'vite.config.ts')), true)
      assert.equal(existsSync(path.join(targetDir, 'AGENTS.md')), true)
      assert.equal(existsSync(path.join(targetDir, '.github/workflows/ci.yml')), true)
      assert.equal(existsSync(path.join(targetDir, '.github/workflows/publish.yml')), true)

      const manifest = JSON.parse(readFileSync(path.join(targetDir, 'plugin.json'), 'utf8'))
      assert.equal(
        manifest.$schema,
        './node_modules/@syncshio/kano-plugin-sdk/src/schemas/plugin-manifest.schema.json'
      )

      const check = await checkPluginProject(targetDir, {
        requireDist: false,
        requireStableVersion: true
      })
      assert.equal(check.valid, true, check.errors.join('; '))
      assert.deepEqual(check.warnings, [])
    }
  } finally {
    await rm(tmpRoot, { recursive: true, force: true })
  }
})
