import { spawnSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'

function assertHexSha(ref) {
  if (!/^[0-9a-f]{7,40}$/.test(ref)) {
    throw new Error('ref must be a 7-40 character hex commit SHA')
  }
}

function assertAncestorOfMaster(ref, cwd) {
  const result = spawnSync('git', ['merge-base', '--is-ancestor', ref, 'origin/master'], {
    cwd,
    encoding: 'utf8',
  })
  if (result.status !== 0) throw new Error(`${ref} is not an ancestor of origin/master`)
}

function fullCommit(ref, cwd) {
  const result = spawnSync('git', ['rev-parse', '--verify', `${ref}^{commit}`], {
    cwd,
    encoding: 'utf8',
  })
  if (result.status !== 0) throw new Error(`${ref} is not a commit`)
  return result.stdout.trim()
}

function writeOutput(sha) {
  const path = process.env.GITHUB_OUTPUT
  if (!path) return
  appendFileSync(path, `sha=${sha}\n`)
}

function main() {
  const ref = process.env.REF ?? ''
  assertHexSha(ref)
  assertAncestorOfMaster(ref, process.cwd())
  const sha = fullCommit(ref, process.cwd())
  writeOutput(sha)
  console.log(`${sha} is an ancestor of origin/master`)
}

try {
  main()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
