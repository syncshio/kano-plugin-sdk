import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { rm } from 'node:fs/promises'

const root = fileURLToPath(new URL('..', import.meta.url))
const output = resolve(root, 'dist')
if (dirname(output) !== resolve(root)) throw new Error('Invalid SDK output directory')
await rm(output, { recursive: true, force: true })
execFileSync(
  process.execPath,
  [
    resolve(root, 'node_modules/typescript/bin/tsc'),
    '-p',
    resolve(root, 'tsconfig.json'),
    '--emitDeclarationOnly'
  ],
  { stdio: 'inherit', windowsHide: true }
)
await build({
  entryPoints: [
    resolve(root, 'src/index.ts'),
    resolve(root, 'src/host.ts'),
    resolve(root, 'src/tailwind.ts'),
    resolve(root, 'src/testing.ts')
  ],
  outdir: output,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  bundle: true,
  external: ['vue']
})
await build({
  entryPoints: [resolve(root, 'src/vite.ts')],
  outdir: output,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  bundle: true,
  external: ['vue', 'vite', '@vitejs/plugin-vue']
})
await build({
  entryPoints: [resolve(root, 'src/cli.ts')],
  outdir: output,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  bundle: true,
  banner: {
    js: '#!/usr/bin/env node'
  },
  external: ['vue', 'vite', '@vitejs/plugin-vue']
})
