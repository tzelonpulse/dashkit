# Lint and codebase health

This page and `llms.txt` are the instructions for these checks. The pre-push hook runs `node ace tuyau:generate` in `apps/admin-example`, then `pnpm check` and `fallow architecture --boundaries`. `pnpm install` sets `core.hooksPath` to `.githooks` when the checkout is a git repo, so every push runs those commands and stops when one exits non-zero. CI runs the same checks on every pull request.

| Command | What it does |
|---|---|
| `pnpm lint` | oxlint across the repo, type-aware, warnings denied |
| `pnpm --filter dashkit lint` | the same, limited to `packages/dashkit` |
| `pnpm --filter admin-example lint` | the same, limited to `apps/admin-example` |
| `pnpm --filter api-example lint` | the same, limited to `apps/api-example` |
| `pnpm fallow` | `fallow audit --base origin/master`. Fails only on findings this branch introduces |
| `pnpm exec fallow architecture --boundaries` | client/server zones over the whole repo. Must be clean |
| `pnpm check` | `pnpm lint && pnpm fallow && pnpm typecheck` |

`pnpm lint` needs the Tuyau registry so type-aware rules can see Inertia's shared props. From `apps/admin-example`, `node ace tuyau:generate` writes it and does not need a `.env`.

The versions are pinned in the root `package.json`: oxlint, `oxlint-tsgolint` (the type-aware backend), and fallow. Config lives in `.oxlintrc.json` and `fallow.toml`.

## What oxlint enforces

Correctness stays at error. The TypeScript, React, import, unicorn, and oxc plugins are on. Jest and Vitest are off, because the tests run on Japa.

Hooks and effects, all errors:

- `react/rules-of-hooks`, `react/exhaustive-deps`
- `react/set-state-in-effect`, `react/no-deriving-state-in-effects`, `react/set-state-in-render`
- `react/purity`, `react/refs`, `react/immutability`, `react/static-components`, `react/no-unstable-nested-components`

No built-in rule can tell a data-fetch effect from any other effect, so effects are banned outright. `no-restricted-imports` rejects a named `useEffect` or `useLayoutEffect` import from `react`. That also rejects `import * as React from 'react'`, because oxlint treats a namespace import as importing those names. A default import is not caught that way, so `no-restricted-properties` also rejects `React.useEffect` and `React.useLayoutEffect`. The message points here and at [Architecture](architecture.md).

The one permanent allowlist entry is `packages/dashkit/src/client/relation_search.ts`. Its effect only aborts the in-flight relation request on unmount. `apps/admin-example/inertia/layouts/default.tsx` is also allowlisted: the Adonis starter layout syncs the URL and flash props to the sonner toaster, which is outside React. A new effect anywhere else is a deliberate edit to `.oxlintrc.json`.

`packages/dashkit/tests/lint_fixtures/` holds the cases that must fail and the handler-fetch case that must pass. `pnpm lint` skips that directory (`--ignore-pattern '**/lint_fixtures/**'`). fallow ignores it too, because the probes import paths that are banned on purpose. `packages/dashkit/tests/lint_rules.spec.ts` runs oxlint on each file and asserts the rule id and the exit code. Overrides replace rule options, so the same effect fixtures are also copied under `packages/dashkit/src/client/` and `apps/admin-example/inertia/` for the lint, then deleted. The example-app import fixtures are copied under `apps/admin-example/` the same way.

Type-aware rules, run with `--type-aware`:

- `typescript/no-floating-promises`, `typescript/no-misused-promises`, `typescript/await-thenable` are errors. Lucid and Knex query builders are thenable and are allowlisted, because calling `.where()` is not a floating task.
- `typescript/consistent-type-imports` is an error.
- `typescript/no-non-null-assertion` is a warning, and test files are excluded. `pnpm lint` still denies warnings, so production code cannot use `!`.
- `typescript/no-explicit-any` is off. Resource generics and Inertia payloads use `any` as the untyped JSON boundary. The reason is in `.oxlintrc.json`.

Imports:

- `import/no-duplicates` and `import/no-self-import` are errors. `import/no-cycle` is off. fallow owns cycles.
- Example apps cannot import `dashkit/src/*` or any specifier that reaches `packages/`.
- `packages/dashkit/src/client/**` cannot import `@adonisjs/*`, `@vinejs/*`, or `knex`.
- Test files cannot import `sinon`, `testdouble`, `esmock`, or `proxyquire`.

`no-restricted-properties` also bans `.pin` (a Japa test left focused) and `waitForTimeout` (a Playwright sleep).

Adonis `bin/server.ts`, `bin/console.ts`, and `bin/test.ts` turn the floating-promise and misused-promise rules off. The process lives on the promise Ignitor returns, and the booting hooks are typed `void` even though the framework awaits them.

## What fallow enforces

`fallow audit` compares the branch with `origin/master` and fails only on findings the branch introduces. Inherited findings are reported and do not fail the run. A tool crash (exit code 2) still fails.

Rules at error: `unused-files`, `unused-exports`, `unresolved-imports`, `circular-dependencies`. `unused-types` and `private-type-leaks` are warnings. Duplication mode is `mild`. Health thresholds stay at the defaults, cyclomatic 20 and cognitive 15. A threshold override needs a `reason`.

Entry points include the package `exports` plus the Adonis bins, `start`, `providers`, `config`, `database`, tests, Inertia pages, and `adonisrc.ts`. Run `fallow recommend` when that list looks wrong.

Zones, first match wins:

1. `shared` — `packages/dashkit/src/shared/**`
2. `client` — `packages/dashkit/src/client/**`
3. `server` — `packages/dashkit/src/**`
4. `examples` — `apps/**`

The client may import `shared` and may import the server only as types. The server may import `shared` and may not import the client. `shared` may not import either zone. Examples are unrestricted in fallow; oxlint's deep-import ban covers them. `boundaries.coverage` reports a source file that matches no zone. Tests and `packages/dashkit/bin` are `allowUnmatched` because they are not part of the runtime split.

## Suppressing a finding

Prefer a real fix. A suppression has to say why, on the same line, after `--`:

```ts
// fallow-ignore-next-line unused-export -- public hook loaded by the Adonis provider
export function boot() {}
```

`require-suppression-reason` is an error, so a comment without the reason fails. `fallow audit` also reports a new suppression in the diff (`added-suppression`) so review can see it. File-level form: `// fallow-ignore-file unused-export -- reason`.

Oxlint uses a different comment, and only for a single justified line:

```ts
// oxlint-disable-next-line unicorn/no-thenable -- the stub is the thenable Lucid query builder
```

Turning a rule off for the repo belongs in `.oxlintrc.json` with a one-line reason next to it, not a scattered disable.
