import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const quote = `['"]`
const pattern = `(from|import\\()[[:space:]]*${quote}dashkit|declare module ${quote}dashkit|@import ${quote}dashkit`

let matches = ''
try {
  matches = execFileSync(
    'git',
    ['grep', '-nE', pattern, '--', ':!**/CHANGELOG.md', ':!pnpm-lock.yaml'],
    { cwd: root, encoding: 'utf8' }
  )
} catch (error) {
  if (error && typeof error === 'object' && 'status' in error && error.status === 1) {
    console.log('no leftover dashkit import specifiers')
    process.exit(0)
  }
  throw error
}

console.error(matches)
console.error('Leftover dashkit import specifier. Use @tzelonpulse/dashkit.')
process.exit(1)
