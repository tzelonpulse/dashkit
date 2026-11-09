import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const scratch = mkdtempSync(join(tmpdir(), 'dashkit-pack-'))

function run(command, args, cwd) {
  execFileSync(command, args, { cwd, stdio: 'inherit' })
}

try {
  run('pnpm', ['--filter', '@shiftsec/dashkit', 'publint'], root)
  run('pnpm', ['--filter', '@shiftsec/dashkit', 'attw'], root)

  const packDir = join(scratch, 'pack')
  run(
    'pnpm',
    ['--filter', '@shiftsec/dashkit', 'pack', '--pack-destination', packDir],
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
    'typescript@~6.0.3',
  ]
  run('pnpm', ['add', join(packDir, tarball), ...peers], app)

  const installed = join(app, 'node_modules', '@shiftsec', 'dashkit')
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
    `const server = await import('@shiftsec/dashkit')
const client = await import('@shiftsec/dashkit/client')
const ui = await import('@shiftsec/dashkit/client/ui')
await import('@shiftsec/dashkit/types')

if (typeof server.defineResource !== 'function') throw new Error('server entry did not load')
if (typeof client.registerDashkit !== 'function') throw new Error('client entry did not load')
if (typeof client.dashkitPages !== 'object') throw new Error('client pages did not load')
if (typeof ui.Badge !== 'function' || typeof ui.Tooltip !== 'function') {
  throw new Error('client/ui entry did not load')
}
console.log('tarball entries loaded')
`
  )
  run('node', ['load.mjs'], app)

  writeFileSync(
    join(app, 'tsconfig.json'),
    JSON.stringify(
      {
        compilerOptions: {
          module: 'NodeNext',
          moduleResolution: 'NodeNext',
          strict: true,
          skipLibCheck: true,
          noEmit: true,
          jsx: 'react-jsx',
        },
        files: ['augment.ts'],
      },
      null,
      2
    )
  )
  writeFileSync(
    join(app, 'augment.ts'),
    `import type { CustomFieldProps } from '@shiftsec/dashkit/types'

declare module '@shiftsec/dashkit/types' {
  interface CustomFields {
    color: { swatches: readonly string[] }
  }
}

export const sample: CustomFieldProps<'color'> = {
  label: 'Color',
  name: 'brandColor',
  value: '#fff',
  props: { swatches: ['#fff'] },
  onChange: () => {},
}

export const bad: CustomFieldProps<'color'> = {
  label: 'Color',
  name: 'brandColor',
  value: '#fff',
  // ${'@'}ts-expect-error swatches are strings
  props: { swatches: [1] },
  onChange: () => {},
}
`
  )
  run('pnpm', ['exec', 'tsc', '--noEmit', '-p', 'tsconfig.json'], app)

  const packed = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'))
  if (packed.name !== '@shiftsec/dashkit') throw new Error('packed name ' + packed.name)
  console.log('tarball smoke ok', packed.name + '@' + packed.version)
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
