import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writeTypeProbe } from './type-probe.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const scratch = mkdtempSync(join(tmpdir(), 'dashkit-pack-'))

function run(command, args, cwd) {
  execFileSync(command, args, { cwd, stdio: 'inherit' })
}

try {
  run('pnpm', ['--filter', '@tzelonpulse/dashkit', 'publint'], root)
  run('pnpm', ['--filter', '@tzelonpulse/dashkit', 'attw'], root)

  const packDir = join(scratch, 'pack')
  run(
    'pnpm',
    ['--filter', '@tzelonpulse/dashkit', 'pack', '--pack-destination', packDir],
    root
  )
  const tarball = readdirSync(packDir).find((name) => name.endsWith('.tgz'))
  if (!tarball) throw new Error('pnpm pack did not write a tarball')

  const app = join(scratch, 'app')
  execFileSync('mkdir', ['-p', app])
  const peers = [
    '@adonisjs/core@^7',
    '@adonisjs/lucid@^22',
    '@vinejs/vine@^4',
    '@inertiajs/react@^3.4',
    'react@^19',
    'react-dom@^19',
    'luxon@^3',
    'typescript@~7.0.2',
  ]
  run('pnpm', ['add', join(packDir, tarball), ...peers], app)

  const installed = join(app, 'node_modules', '@tzelonpulse', 'dashkit')
  if (existsSync(join(installed, 'src'))) {
    throw new Error('the tarball shipped src/')
  }
  if (!existsSync(join(installed, 'dist', 'theme.css'))) {
    throw new Error('the tarball is missing dist/theme.css')
  }
  if (!existsSync(join(installed, 'dist', 'client', 'index.js'))) {
    throw new Error('the tarball is missing dist/client')
  }
  if (!existsSync(join(installed, 'dist', 'shared', 'column_format.js'))) {
    throw new Error('the tarball is missing dist/shared')
  }

  const probe = join(installed, 'dist', 'resolve_shared.mjs')
  writeFileSync(
    probe,
    `import { DEFAULT_COLUMN_LOCALE } from '#shared/column_format'
import { registerComponents } from '#shared/component_registry'

const column = import.meta.resolve('#shared/column_format')
const registry = import.meta.resolve('#shared/component_registry')
for (const resolved of [column, registry]) {
  if (!resolved.includes('/dist/shared/') || resolved.includes('/src/')) {
    throw new Error('unexpected #shared resolution: ' + resolved)
  }
}
if (DEFAULT_COLUMN_LOCALE !== 'en-US') throw new Error('shared module did not load')
if (typeof registerComponents !== 'function') throw new Error('component registry did not load')
console.log(column)
console.log(registry)
`
  )
  run('node', [probe], app)

  writeFileSync(
    join(app, 'load.mjs'),
    `const server = await import('@tzelonpulse/dashkit')
const client = await import('@tzelonpulse/dashkit/client')
const ui = await import('@tzelonpulse/dashkit/client/ui')
const testing = await import('@tzelonpulse/dashkit/testing')
const provider = await import('@tzelonpulse/dashkit/provider')
const services = import.meta.resolve('@tzelonpulse/dashkit/services/main')
await import('@tzelonpulse/dashkit/types')
const commands = await import('@tzelonpulse/dashkit/commands')
const { readFileSync } = await import('node:fs')
const themeUrl = import.meta.resolve('@tzelonpulse/dashkit/theme.css')
const themeCss = readFileSync(new URL(themeUrl), 'utf8')

if (typeof server.defineResource !== 'function') throw new Error('server entry did not load')
if (typeof client.registerDashkit !== 'function') throw new Error('client entry did not load')
if (typeof client.dashkitPages !== 'object') throw new Error('client pages did not load')
if (typeof ui.Badge !== 'function' || typeof ui.Tooltip !== 'function') {
  throw new Error('client/ui entry did not load')
}
if (typeof testing.assertActionFlash !== 'function') throw new Error('testing entry did not load')
if (typeof provider.default !== 'function') throw new Error('provider entry did not load')
if (!services.includes('services/main')) throw new Error('services/main did not resolve: ' + services)
const meta = await commands.getMetaData()
if (!meta.some((command) => command.commandName === 'make:dashkit:resource')) {
  throw new Error('commands metadata missing make:dashkit:resource')
}
if (!themeCss.includes('@layer base') || !themeCss.includes('--sidebar-foreground')) {
  throw new Error('theme.css is missing @layer base or --sidebar-foreground')
}
console.log('tarball entries loaded')
`
  )
  run('node', ['load.mjs'], app)

  writeTypeProbe(app)
  run('pnpm', ['exec', 'tsc', '--noEmit', '-p', 'tsconfig.json'], app)

  const packed = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'))
  if (packed.name !== '@tzelonpulse/dashkit') throw new Error('packed name ' + packed.name)
  if (packed.license !== 'Apache-2.0') throw new Error('packed license ' + packed.license)
  if (packed.publishConfig) throw new Error('packed package still has publishConfig')
  const license = readFileSync(join(installed, 'LICENSE'), 'utf8')
  if (!license.includes('Copyright 2026 Tzelon Machluf')) throw new Error('tarball LICENSE copyright')
  const notice = readFileSync(join(installed, 'NOTICE'), 'utf8')
  if (!notice.includes('Copyright (c) 2023 shadcn')) throw new Error('tarball NOTICE is missing the shadcn/ui MIT notice')
  console.log('tarball smoke ok', packed.name + '@' + packed.version)
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
