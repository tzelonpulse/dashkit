# Running the tests

Two suites, both expected green on a fresh clone after the commands below. How to write a test is [Ground rules](#ground-rules).

| Suite | Command | Expected |
|---|---|---|
| `packages/dashkit` unit | `pnpm --filter dashkit test` | 92 passed |
| `apps/admin-example` functional + browser | `node ace test` | 95 passed |

GitHub Actions (`.github/workflows/test.yml`) runs both on pull requests and on pushes to `master`.

## Prerequisites

- Node.js 24 (`engines.node` is `>=24`)
- pnpm 10
- Chromium, for the admin-example browser suite (installed with Playwright below)

```bash
pnpm install --frozen-lockfile
```

`prepare` compiles `packages/dashkit` during install. That is required before either suite.

## Library unit tests

```bash
pnpm --filter dashkit test
pnpm --filter dashkit typecheck   # also a step on the unit CI job
```

## admin-example (functional + browser)

From a fresh checkout the suite needs an app key. The registry and `node ace build` do not. Nothing needs `node ace serve`, and nothing needs `apps/api-example` running.

```bash
pnpm --filter admin-example exec playwright install --with-deps chromium

cd apps/admin-example
node ace tuyau:generate          # writes .adonisjs/client/registry; no .env required
node ace build                   # generates the registry itself before Vite; no .env required

cp .env.example .env             # the test app boots for real and validates APP_KEY
node ace generate:key
node ace test                    # functional + browser, 95 passed
```

`node ace test` generates the registry again itself. `tmp/.gitkeep` is committed (SQLite lives in `tmp/`). Do not delete that file; `.gitignore` ignores everything else under `tmp/`.

## `@poppinss/utils` pin

The root `package.json` `pnpm.overrides` pins `@poppinss/utils` to `7.1.2`. pnpm only applies overrides from the workspace root, which is why the pin is not on an app package.

It landed with the AdonisJS and Tuyau upgrade in commit `4ed37ff` (PR #4). That commit says the pin is there so the app key type matches the encryption driver (`config/encryption.ts` passes `env.get('APP_KEY')` into the driver). The commit does not name a later release that removes the need for it. Drop the override when `pnpm --filter admin-example typecheck` still passes without it — that is the check that the app key type and the encryption driver agree.

### Tuyau registry

`inertia/client.ts` imports `@generated/registry` (`.adonisjs/client/registry`). Only the dev server used to write it, on the `routesScanned` hook, so a fresh checkout failed every browser test and `node ace build`.

`node ace tuyau:generate` writes the server indexes if they are missing, fills any env var the boot schema requires (including a throwaway `APP_KEY`) when it is unset, scans routes, and writes `.adonisjs/client/registry` (`index.ts`, `schema.d.ts`, `tree.d.ts`) plus `.adonisjs/server/routes.d.ts` (so `toRoute` typechecks during `node ace build`). It runs:

- when you invoke the command
- at the start of `node ace test`
- from the `buildStarting` hook, before Vite, during `node ace build`

### Products and `API_EXAMPLE_URL`

`ProductResource` is an `ApiSource` (`API_EXAMPLE_URL`, default `http://localhost:3335/products` for the dev app). The test process does not use that default:

- When `API_EXAMPLE_URL` is unset, `node ace test` listens on an ephemeral port with an in-process stub of `/products` (the same catalog as `apps/api-example`, including "Keyboard") and points the resource at it.
- When `API_EXAMPLE_URL` is set, that URL is used instead. Start and seed `apps/api-example` first if you point at it (`cp .env.example .env`, `node ace migration:run --force`, `node ace db:seed`, serve on `:3335`). `apps/api-example/tmp/.gitkeep` is committed so SQLite has a directory.
- If the URL does not answer, the suite stops immediately with an error naming `API_EXAMPLE_URL`. It does not wait on a request timeout.

```bash
# optional: exercise the real upstream instead of the stub
cd apps/api-example && cp .env.example .env && node ace migration:run --force && node ace db:seed && node ace serve
cd ../admin-example && API_EXAMPLE_URL=http://127.0.0.1:3335/products node ace test
```

## Ground rules

Seven rules for `packages/dashkit`, `apps/admin-example`, and `apps/api-example`. Lint and boundary rules are proven by a documented probe run on the pull request, never by committed lint fixtures. The full text lives on this page. `llms.txt` carries the short form. `AGENTS.md`, `CLAUDE.md`, and `.cursor/rules` stay absent.

### 1. Layers

Put the test in the cheapest layer that can prove the behavior. A browser test covers the user flow. A functional test already covers status codes, props, and authorization.

- **Unit** (`packages/dashkit/tests`). Builders, `parseFilterInput`, data sources against a test database or a stubbed `fetch`, reducers, and pure client helpers. A debounce uses fake timers.
- **Functional** (`apps/admin-example/tests/functional`). HTTP behavior: status codes, the Inertia props shape, authorization, validation errors, and query-string parsing.
- **Browser** (`apps/admin-example/tests/browser`). User flows on a real page.
- **Type** (`apps/admin-example/tests/types/`). Every public generic API gets a no-cast fixture here, compiled by `pnpm --filter admin-example typecheck` (the app `tsconfig` includes this directory). It is not a Japa test. Follow `filter_query_types.ts`: an `AssertExact` check that rejects `any` (`IsAny` makes `IsExact` false, because `any` is assignable both ways), plus at least one `@ts-expect-error` negative case.

Every acceptance criterion in a PRD maps to at least one named test, and the PR checklist lists those names.

Examples:

- Unit: `packages/dashkit/tests/filters.spec.ts`, `coerces each query-string shape and drops unknown options`.
- Functional: `apps/admin-example/tests/functional/dashkit/posts.spec.ts`, `update rejects invalid payload and does not persist`.
- The functional file `apps/admin-example/tests/functional/dashkit/crud.spec.ts`, `create renders an empty form, store persists and redirects to edit`, already proves store and the redirect. The browser file `apps/admin-example/tests/browser/dashkit_crud.spec.ts`, `full journey: index → create → edit redirect → index → delete`, covers the click path and leaves the status code to that functional test.
- Type: `apps/admin-example/tests/types/filter_query_types.ts`, `filterQueryTypes`. `AssertExact<QueryOf<LucidSource<typeof Post>>, LucidQuery<typeof Post>>` rejects `any`. `@ts-expect-error` on `query.preload('notARelation')` is the negative case.

`useRelationOptions` in `packages/dashkit/src/client/relation_search.ts` debounces search. The suite has no test that advances a fake clock through that delay. The decision of whether to fetch is covered without a wait by `packages/dashkit/tests/relation_search.spec.ts`, `a preloaded filter does not fetch on open, and the form field does`.

### 2. Both sources

A feature that touches data has tests on LucidSource and on ApiSource. ApiSource in the admin-example suite goes through the products stub (`apps/admin-example/tests/helpers/products_stub.ts`). `node ace test` listens on an ephemeral port with that stub when `API_EXAMPLE_URL` is unset, and points `ProductResource` at it. When a feature cannot apply to a source, the PR says so and the test asserts the documented error or fallback.

The target shape is one shared suite, `dataSourceContract(name, makeSource)`, running the same list, search, sort, filter, relation, and CRUD cases against LucidSource and against ApiSource on the products stub. That helper is not in the repo. Until it is, add the case to both sources in the same change.

Examples:

- LucidSource: `apps/admin-example/tests/functional/dashkit/lucid_source.spec.ts`, `list applies filters and sort`.
- ApiSource through the products stub (the assertion looks for "Keyboard", which the stub serves): `apps/admin-example/tests/functional/dashkit/table_filters.spec.ts`, `products ApiSource receives ternary and multi-select values`.
- Documented fallback when the source cannot run a Lucid callback: `packages/dashkit/tests/relation_filters.spec.ts`, `rejects a missing relation, Lucid-only callbacks on ApiSource, and a bad default`.

### 3. Behavior, not internals

Assert on what a user or caller sees: Inertia props, response JSON, DOM text, roles, and the SQL a builder produces through `toSQL()`. Call dashkit modules directly. Stub only at the edges: `fetch`, the upstream API, and the clock. Prefer role and label locators (`getByRole`, `getByLabel`) over CSS selectors. The suite does not use snapshot assertions.

Examples:

- Props: `apps/admin-example/tests/functional/dashkit/crud.spec.ts`, `index renders dashkit/index with the TableSchema`.
- SQL: `apps/admin-example/tests/functional/dashkit/relation_filters.spec.ts`, `_none alone and _none with ids stay inside one group` (calls `query.toSQL()`).
- A stubbed `fetch` at the edge: `packages/dashkit/tests/relation_search.spec.ts`, `loadRelationOptions returns ok, aborted, and error`.
- Role locators: `apps/admin-example/tests/browser/dashkit_filters.spec.ts`, `a single select narrows the table and All clears it`.

Index and relation tests assert the query count stays the same as the table grows, at 1 row and at 25 rows, with a query listener on the test connection. An N+1 fails the test. The listener pattern is already in `apps/admin-example/tests/functional/dashkit/relation_filters.spec.ts`, `author id filters posts, and the chip label is resolved in one query` (`knex.on('query')`, one `users` `IN` lookup). That test does not compare 1 row with 25, and there is no shared query-count helper.

### 4. Fixed data

Records and factories use fixed values. A test does not draw random data unless the seed is fixed. Each functional test runs in a global transaction (`testUtils.db().withGlobalTransaction()`). Each browser test truncates in `group.each.setup` (`testUtils.db().truncate()`). Tests do not depend on order. A test that reads the wall clock freezes it first.

Examples:

- Fixed names and emails: `apps/admin-example/tests/functional/dashkit/relation_filters.spec.ts`, `author id filters posts, and the chip label is resolved in one query` (Dana Levi, `dana@example.com`). The group `Dashkit relation filters` wraps that test in `withGlobalTransaction()`.
- Truncate before a browser test: `apps/admin-example/tests/browser/dashkit_crud.spec.ts`, group `Dashkit CRUD (browser)`, test `full journey: index → create → edit redirect → index → delete`.
- A fixed timestamp instead of `Date.now()`: `apps/admin-example/tests/browser/dashkit_table_columns.spec.ts`, `posts render boolean, colored badge, icon, image, and Lucid money` (`DateTime.fromISO('2026-03-15T15:04:00.000Z')`).

No test in the suite freezes `Date.now()`.

### 5. No sleeps

Wait on state: `locator.waitFor()`, `waitForURL`, `waitForResponse`, or a poll in the style of Japa's `assert.eventually`. oxlint bans `waitForTimeout` with `no-restricted-properties`. See [Lint and codebase health](lint.md).

Example: `apps/admin-example/tests/browser/dashkit_filters.spec.ts`, `a single select narrows the table and All clears it`, waits with `waitForURL` and `getByRole(...).waitFor()`.

### 6. Every bug fix has a regression test

The test fails without the fix, and its name states the failure. The PR names that test. Run it against the parent commit and paste the failing output in the PR body.

Example: `packages/dashkit/tests/relation_search.spec.ts`, `an older response does not replace the newer list`.

### 7. Every PR covers the layers the feature has

Where the change has a unit, functional, browser, or type surface, the PR includes that layer. The PRD test plan names the tests. A docs-only change says so.

Table filters are the example of one feature across the layers:

- Unit: `packages/dashkit/tests/filters.spec.ts`, `coerces each query-string shape and drops unknown options`.
- Functional: `apps/admin-example/tests/functional/dashkit/table_filters.spec.ts`, `filter narrows the table and is echoed back`.
- Browser: `apps/admin-example/tests/browser/dashkit_filters.spec.ts`, `a single select narrows the table and All clears it`.
- Type: `apps/admin-example/tests/types/filter_query_types.ts`, `filterQueryTypes`.

### Hygiene

One behavior per test, and the name states it. Example: `apps/admin-example/tests/functional/dashkit/lucid_source.spec.ts`, `find returns null for a missing id`.

oxlint bans a committed `.pin()` (`no-restricted-properties`). A skipped test links an issue. The suite currently has no skipped test, so there is no example of that link. fallow's diff-risk rules flag a newly skipped test.
