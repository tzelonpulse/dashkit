# Lint and codebase health

This page and `llms.txt` are the instructions for these checks. The pre-push hook runs `node ace tuyau:generate` in `apps/admin-example`, then `pnpm check` and `fallow architecture --boundaries`. `pnpm install` sets `core.hooksPath` to `.githooks` when the checkout is a git repo, so every push runs those commands and stops when one exits non-zero. CI runs the same checks on every pull request. The lint and fallow job also runs `pnpm typecheck`, which typechecks every workspace, including `apps/admin-example/tests/types`.

| Command | What it does |
|---|---|
| `pnpm lint` | oxlint across the repo, type-aware, warnings denied |
| `pnpm --filter @tzelonpulse/dashkit lint` | the same, limited to `packages/dashkit` |
| `pnpm --filter admin-example lint` | the same, limited to `apps/admin-example` |
| `pnpm --filter api-example lint` | the same, limited to `apps/api-example` |
| `pnpm fallow` | `fallow audit --base origin/master`. Fails only on findings this branch introduces |
| `pnpm exec fallow architecture --boundaries` | layer zones over the whole repo. Must be clean |
| `pnpm check` | `pnpm lint && pnpm fallow && pnpm typecheck` |

`pnpm lint` needs the Tuyau registry so type-aware rules can see Inertia's shared props. From `apps/admin-example`, `node ace tuyau:generate` writes it and does not need a `.env`.

The versions are pinned in the root `package.json`: oxlint, `oxlint-tsgolint` (the type-aware backend), and fallow. Config lives in `.oxlintrc.json` and `fallow.toml`.

## TypeScript version

`tsc` is TypeScript 7.0.2. `packages/dashkit`, `apps/admin-example`, and `apps/api-example` each depend on `@typescript/native` (`npm:typescript@~7.0.2`). pnpm links that package's `tsc` into the workspace `node_modules/.bin`, so the existing `tsc` scripts typecheck and emit with the native compiler. `pnpm --filter <workspace> exec tsc --version` prints `Version 7.0.2` in all three. The root package does not run `tsc`.

TypeScript 7.0 has no programmatic API. The dependency named `typescript` stays on the 6.0 API in those same three workspaces: `npm:@typescript/typescript6@~6.0.2`, which loads `typescript@6.0.3` and exposes `tsc6`. These tools import that API and cannot move yet:

- `@adonisjs/assembler` peers on `typescript@^5.0.0 || ^6.0.0`. `node ace build`, `node ace test`, and the `.adonisjs` codegen use it.
- `@poppinss/ts-exec` runs `packages/dashkit` tests and `apps/api-example` tests.
- `@arethetypeswrong/core` (the `attw` check in the tarball smoke) pins its own `typescript@5.6.1-rc`. That copy is not the workspace compiler.

`oxlint-tsgolint` and `fallow-type-aware` already depend on `typescript@7` themselves. The tarball smoke and the git-install smoke typecheck a consumer project with `typescript@~7.0.2`.

## What oxlint enforces

Correctness stays at error. The TypeScript, React, import, unicorn, and oxc plugins are on. Jest and Vitest are off, because the tests run on Japa.

Hooks and effects, all errors:

- `react/rules-of-hooks`, `react/exhaustive-deps`
- `react/set-state-in-effect`, `react/no-deriving-state-in-effects`, `react/set-state-in-render`
- `react/purity`, `react/refs`, `react/immutability`, `react/static-components`, `react/no-unstable-nested-components`

No built-in rule can tell a data-fetch effect from any other effect, so effects are banned outright. `no-restricted-imports` rejects a named `useEffect` or `useLayoutEffect` import from `react`. That also rejects `import * as React from 'react'`, because oxlint treats a namespace import as importing those names. A default import is not caught that way, so `no-restricted-properties` also rejects `React.useEffect` and `React.useLayoutEffect`. The message points here and at [Architecture](architecture.md).

The one permanent allowlist entry is `packages/dashkit/src/client/relation_search.ts`. Its effect only aborts the in-flight relation request on unmount. `apps/admin-example/inertia/layouts/default.tsx` is also allowlisted: the Adonis starter layout syncs the URL and flash props to the sonner toaster, which is outside React. A new effect anywhere else is a deliberate edit to `.oxlintrc.json`. Oxlint overrides replace a rule's options instead of merging them, so any new override in `.oxlintrc.json` that touches `no-restricted-imports` or `no-restricted-properties` must repeat the effect ban, or the ban silently disappears for those files.

Type-aware rules, run with `--type-aware`:

- `typescript/no-floating-promises`, `typescript/no-misused-promises`, `typescript/await-thenable` are errors. Lucid and Knex query builders are thenable and are allowlisted, because calling `.where()` is not a floating task. `LucidQuery` is that builder under dashkit's name, so the name is allowlisted too. The entry is a bare name: a `package` specifier does not match a type declared in this workspace.
- `typescript/consistent-type-imports` is an error.
- `typescript/no-non-null-assertion` is a warning, and test files are excluded. `pnpm lint` still denies warnings, so production code cannot use `!`.
- `typescript/no-explicit-any` is off. Resource generics and Inertia payloads use `any` as the untyped JSON boundary. The reason is in `.oxlintrc.json`.

Imports:

- `import/no-duplicates` and `import/no-self-import` are errors. `import/no-cycle` is off. fallow owns cycles.
- Example apps cannot import `@tzelonpulse/dashkit/src/*` or any specifier that reaches `packages/`.
- `packages/dashkit/src/client/**` cannot import `@adonisjs/*`, `@vinejs/*`, or `knex`.
- Test files cannot import `sinon`, `testdouble`, `esmock`, or `proxyquire`. The message points at the products stub.

`no-restricted-properties` also bans `.pin` (a Japa test left focused) and `waitForTimeout` (a Playwright sleep). Those two properties are set on the root rule, so they apply inside test files. The four import bans live on the test-file override, which repeats the `useEffect` / `useLayoutEffect` ban, because an override replaces a rule's options instead of merging them.

Those six bans are the lint-enforceable test ground rules from [Running the tests](testing.md). Lint and boundary rules are proven by a documented probe run on the pull request, never by committed lint fixtures.

Adonis `bin/server.ts`, `bin/console.ts`, and `bin/test.ts` turn the floating-promise and misused-promise rules off. The process lives on the promise Ignitor returns, and the booting hooks are typed `void` even though the framework awaits them.

## What fallow enforces

`fallow audit` compares the branch with `origin/master` and fails only on findings the branch introduces. Inherited findings are reported and do not fail the run. A tool crash (exit code 2) still fails.

Rules at error: `unused-files`, `unused-exports`, `unresolved-imports`, `circular-dependencies`. `unused-types` and `private-type-leaks` are warnings. Duplication mode is `mild`. Health thresholds stay at the defaults, cyclomatic 20 and cognitive 15. A threshold override needs a `reason`.

Entry points include the package `exports`. Fallow already detects the Adonis bins, `start`, `providers`, and `config`, so those globs are not listed again. The `entry` list adds `database`, tests, Inertia pages, `ssr.tsx`, `adonisrc.ts`, `packages/dashkit/tests`, and `scripts`. `ignoreDependencies` lists `better-sqlite3`, `hot-hook`, and `@adonisjs/prettier-config`: they are used from config and `package.json` keys, not from an import. Run `fallow recommend` when that list looks wrong.

Zones, first match wins. `requireAllFiles` is on. The diagram and the full import table are in [Architecture](architecture.md).

1. `public_api` — `index.ts`, `client/index.ts`, `providers/dashkit_provider.ts`, `services/main.ts`, `commands/main.ts`. May import every zone. Only this zone re-exports the adapters.
2. `shared` — `packages/dashkit/src/shared/**`. Nothing else.
3. `client_ui` — `client/ui/**`, `client/lib/**`. Nothing else.
4. `client` — the rest of `client/**`. `client_ui` and `shared`, plus type-only `contracts`.
5. `contracts` — `schema/types.ts`, `schema/*_types.ts`, `schema/hints.ts`, `data_source/types.ts`. `shared`, for the column format types `table_types` re-exports.
6. `source_core` — `data_source/scoped_source.ts`, `data_source/pivot_scoped_source.ts`. `contracts`.
7. `adapters` — the rest of `data_source/**`. `contracts` and `source_core`. The only place that imports `@adonisjs/lucid`.
8. `compile` — the rest of `schema/**`. `dsl`, `contracts`, `source_core`, `shared`.
9. `http` — controllers, providers, services, uploads, `registry.ts`. `compile`, `dsl`, `contracts`, `source_core`, `shared`. Not `adapters`.
10. `commands` — `commands/**`. May import `shared` (the theme token list). Nothing else.
11. `testing` — `packages/dashkit/src/testing/**`. Type-only `contracts`. This is the `@tzelonpulse/dashkit/testing` export. Oxlint rejects a runtime import from `@japa/` or `@adonisjs/` (a `import type` is allowed). `client` cannot import it.
12. `dsl` — top-level `src/*.ts`. `contracts` and `shared`.
13. `admin_example` — `apps/admin-example/**`.
14. `api_example` — `apps/api-example/**`. Nothing else, including the other app.

`dsl`, `compile`, and `http` do not import `LucidSource` or `ApiSource`. The `allowTypeOnly` entries are `client` → `contracts` and `testing` → `contracts`.

fallow attributes a named import through `index.ts` to the file that defines the name, not to `public_api`. `admin_example` therefore allows `public_api`, `adapters`, `dsl`, `contracts`, `client`, `client_ui`, `compile`, `shared`, `source_core`, `http`, `commands`, and `testing`. `client_ui` is on that list because `@tzelonpulse/dashkit/client/ui` re-exports it. oxlint still rejects `@tzelonpulse/dashkit/src/*` and a relative path into `packages/` from an app or a test.

Adding a file: put it in the directory for its zone. A new package export goes on the `public_api` list, above the broader pattern, or the first match will file it somewhere else. A new top-level `src/*.ts` file is `dsl`. A new `schema/*_types.ts` file is `contracts`; a new builder under `schema/` is `compile`. `requireAllFiles` fails when a source file matches no zone. Tests, `packages/dashkit/bin`, and `scripts/` stay in `allowUnmatched`.

The `dsl` glob warns that `*` does not match `/`. That is the point: nested files belong to earlier zones. Do not widen it to `**`.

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
