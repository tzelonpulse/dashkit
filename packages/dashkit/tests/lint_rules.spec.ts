import { test } from '@japa/runner'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const oxlint = join(repoRoot, 'node_modules/.bin/oxlint')

const EFFECT_MESSAGE = 'Fetch from event handlers and derive state; see docs/architecture.md'

function lint(relativePath: string) {
  const result = spawnSync(
    oxlint,
    ['--type-aware', '--deny-warnings', '--format', 'json', join(repoRoot, relativePath)],
    { cwd: repoRoot, encoding: 'utf8' }
  )
  const report = JSON.parse(result.stdout) as {
    diagnostics: Array<{ code: string; message: string; help?: string }>
  }
  return {
    status: result.status ?? 1,
    diagnostics: report.diagnostics,
  }
}

test.group('oxlint effect rule', () => {
  test('a named useEffect import fails', ({ assert }) => {
    const result = lint('packages/dashkit/tests/lint_fixtures/effect_fetch.tsx')
    assert.notEqual(result.status, 0)
    assert.include(
      result.diagnostics.map((diagnostic) => diagnostic.code),
      'eslint(no-restricted-imports)'
    )
    assert.include(
      result.diagnostics.map((diagnostic) => `${diagnostic.message}\n${diagnostic.help ?? ''}`).join('\n'),
      EFFECT_MESSAGE
    )
  })

  test('a named useLayoutEffect import fails', ({ assert }) => {
    const result = lint('packages/dashkit/tests/lint_fixtures/effect_layout.tsx')
    assert.notEqual(result.status, 0)
    assert.include(
      result.diagnostics.map((diagnostic) => diagnostic.code),
      'eslint(no-restricted-imports)'
    )
  })

  test('React.useEffect through a namespace import fails', ({ assert }) => {
    const result = lint('packages/dashkit/tests/lint_fixtures/effect_namespace.tsx')
    assert.notEqual(result.status, 0)
    const ruleIds = result.diagnostics.map((diagnostic) => diagnostic.code)
    assert.include(ruleIds, 'eslint(no-restricted-imports)')
    assert.include(ruleIds, 'eslint(no-restricted-properties)')
  })

  test('React.useEffect through a default import fails', ({ assert }) => {
    const result = lint('packages/dashkit/tests/lint_fixtures/effect_default.tsx')
    assert.notEqual(result.status, 0)
    const ruleIds = result.diagnostics.map((diagnostic) => diagnostic.code)
    assert.include(ruleIds, 'eslint(no-restricted-properties)')
    assert.include(
      result.diagnostics.map((diagnostic) => `${diagnostic.message}\n${diagnostic.help ?? ''}`).join('\n'),
      EFFECT_MESSAGE
    )
  })

  test('an effect that copies props into state fails', ({ assert }) => {
    const result = lint('packages/dashkit/tests/lint_fixtures/effect_derive.tsx')
    assert.notEqual(result.status, 0)
    const ruleIds = result.diagnostics.map((diagnostic) => diagnostic.code)
    assert.include(ruleIds, 'eslint(no-restricted-imports)')
    assert.include(ruleIds, 'react(no-deriving-state-in-effects)')
  })

  test('a fetch started from an event handler passes', ({ assert }) => {
    const result = lint('packages/dashkit/tests/lint_fixtures/ok_handler_fetch.tsx')
    assert.equal(result.status, 0)
    assert.deepEqual(result.diagnostics, [])
  })

  test('the allowlisted unmount cleanup passes', ({ assert }) => {
    const result = lint('packages/dashkit/src/client/relation_search.ts')
    assert.equal(result.status, 0)
    assert.deepEqual(result.diagnostics, [])
  })
})
