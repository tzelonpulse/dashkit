import { test } from '@japa/runner'
import { spawnSync } from 'node:child_process'
import { copyFileSync, rmSync } from 'node:fs'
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

const BAD_EFFECTS = [
  'effect_fetch.tsx',
  'effect_layout.tsx',
  'effect_namespace.tsx',
  'effect_default.tsx',
  'effect_derive.tsx',
] as const

const EFFECT_PLACEMENTS = ['packages/dashkit/src/client', 'apps/admin-example/inertia'] as const

function withCopies(copies: Array<{ from: string; to: string }>, run: () => void) {
  const written = copies.map((copy) => {
    const destination = join(repoRoot, copy.to)
    copyFileSync(join(repoRoot, copy.from), destination)
    return destination
  })
  try {
    run()
  } finally {
    for (const destination of written) rmSync(destination, { force: true })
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

  test('the effect ban fails under the client override and the example-app override', ({
    assert,
  }) => {
    const copies = BAD_EFFECTS.flatMap((name) =>
      EFFECT_PLACEMENTS.map((directory) => ({
        from: `packages/dashkit/tests/lint_fixtures/${name}`,
        to: `${directory}/lint_probe_${name}`,
      }))
    )
    withCopies(copies, () => {
      for (const copy of copies) {
        const result = lint(copy.to)
        assert.notEqual(result.status, 0, copy.to)
        const ruleIds = result.diagnostics.map((diagnostic) => diagnostic.code)
        const expectsProperties = copy.from.endsWith('effect_default.tsx')
        assert.include(
          ruleIds,
          expectsProperties ? 'eslint(no-restricted-properties)' : 'eslint(no-restricted-imports)',
          copy.to
        )
      }
    })
  })

  test('an example app cannot import dashkit internals', ({ assert }) => {
    const copies = [
      {
        from: 'packages/dashkit/tests/lint_fixtures/app_deep_import.tsx',
        to: 'apps/admin-example/inertia/lint_probe_app_deep_import.tsx',
      },
      {
        from: 'packages/dashkit/tests/lint_fixtures/app_relative_packages.tsx',
        to: 'apps/admin-example/lint_probe_app_relative_packages.tsx',
      },
    ]
    withCopies(copies, () => {
      for (const copy of copies) {
        const result = lint(copy.to)
        assert.notEqual(result.status, 0, copy.to)
        assert.include(
          result.diagnostics.map((diagnostic) => diagnostic.code),
          'eslint(no-restricted-imports)',
          copy.to
        )
      }
    })
  })
})
