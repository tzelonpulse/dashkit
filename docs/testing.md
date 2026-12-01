# Running the tests

## Run

Node.js 24 and pnpm 10. `pnpm install --frozen-lockfile` runs the workspace `prepare` script, which compiles `packages/dashkit` with TypeScript 7 `tsc` (server `dist/` and client `dist/client`). The published package does not build on install: `prepack` builds it before `pnpm pack` or publish. Browser tests need Chromium. The admin app validates `APP_KEY`, so copy `.env.example` and generate a key before `node ace test`. Nothing needs `node ace serve`.

```bash
pnpm install --frozen-lockfile
pnpm --filter admin-example exec playwright install --with-deps chromium
cd apps/admin-example && cp .env.example .env && node ace generate:key
```

| Layer | Whole suite | One file |
|---|---|---|
| Unit | `pnpm --filter @tzelonpulse/dashkit test` | `pnpm --filter @tzelonpulse/dashkit test -- --files <f>` |
| API example | `pnpm --filter api-example test` | the same command |
| Functional | `cd apps/admin-example && node ace test` | `node ace test --files <f>` from `apps/admin-example` |
| Browser | the same `node ace test` | `node ace test --files <f>` from `apps/admin-example` |
| Type | `pnpm --filter admin-example typecheck` | the same command compiles `tests/types/` |
| Pack | `pnpm pack:smoke` | `pnpm pack`, then a clean install of the tarball |
| Git install | `pnpm git:smoke` | the release tree in a local bare repo, tagged `v0.0.0-smoke`, installed with npm, pnpm 10, and Yarn 4 |

`<f>` is the test file path inside that package, for example `tests/filters.spec.ts` or `tests/functional/dashkit/posts.spec.ts`. `pnpm test` at the repo root runs the dashkit unit suite, `pnpm --filter api-example test`, and then `node ace test`.

GitHub Actions runs those suites, `pnpm pack:smoke`, and `pnpm git:smoke`, on pull requests and on pushes to `master`. The git smoke is the "Git install smoke" step in the tarball smoke job. `apps/admin-example/tmp/.gitkeep` stays committed so SQLite has a directory.

The functional suite also runs on Postgres 16 in CI, in the job `apps/admin-example (functional, postgres)`. Browser tests and unit tests stay on SQLite. `DB_CONNECTION` selects the connection and defaults to `sqlite`. `pg` reads `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_DATABASE`. No seeds: each test creates its own rows. The Postgres job sets `TZ=UTC`. Date-range bounds use the app `TZ` from the test (`useTimeZone`), not the database session time zone.

```bash
export DB_CONNECTION=pg DB_HOST=127.0.0.1 DB_PORT=5432 \
  DB_USER=dashkit DB_PASSWORD=dashkit DB_DATABASE=dashkit_test TZ=UTC
cd apps/admin-example
node ace migration:run
node ace test functional
```

`node ace` from the repo root is the wrong folder. Ace lives in `apps/admin-example`.

A missing Tuyau registry fails the browser suite and type-aware lint. From that app, `node ace tuyau:generate` writes it and does not need a `.env`. `node ace test` and `node ace build` write it as well.

When `API_EXAMPLE_URL` is unset, `node ace test` serves the in-process products stub.
Point it at `http://127.0.0.1:3335/products` only when `apps/api-example` is already running and seeded.

```ts
await using stub = await startProductsStub()
```

`Symbol.asyncDispose` closes that stub, and closes a temp upload directory from `openUploadDir()`. A cleanup error does not fail the test.

## Choosing a layer

Use the lightest layer that can falsify the behavior. Browser tests cover a small number of critical journeys, not edge cases or copy text.
A type fixture is not a Japa test. `pnpm --filter admin-example typecheck` compiles it.

| Layer | Use when | Avoid when |
|---|---|---|
| Unit | Builders, data sources, reducers, and pure helpers. A debounce uses fake timers. | HTTP status, or a rendered page |
| Functional | Status codes, Inertia props, authorization, validation, and query strings | A click path |
| Browser | One critical journey on a real page | Edge cases, copy text, or a fact a functional test already proves |
| Type | A public generic needs a no-cast `AssertExact` (it rejects `any`) and a `@ts-expect-error`, compiled from `apps/admin-example/tests/types/` | Runtime behavior |

## Rules

Known breaks are listed in [#58](https://github.com/ShiftSec/dashkit/issues/58). Lint and boundary rules are proven by a probe run on the pull request, never by committed lint fixtures.

1. **Both sources.** A data change is tested on LucidSource and on ApiSource through the products stub (`apps/admin-example/tests/helpers/products_stub.ts`).
   When a source cannot do it, the PR says so and the test asserts the documented error or fallback.
2. **Behavior, not internals.** Assert on props, response JSON, DOM text, roles, and `toSQL()`. Call dashkit modules directly.
   Stub only `fetch`, the upstream API, and the clock. Prefer role and label locators over CSS selectors.
3. **No test-only code in `src`.** Helpers and fixtures live under `tests/`.
   A file under `src/` that exists only so a test can import it does not belong there.
   `@tzelonpulse/dashkit/testing` is the exception that is not one: it is public API for consumer apps, built from `src/testing` and exported as `@tzelonpulse/dashkit/testing`.
4. **Fixed data.** Each test sets fixed records itself. Group hooks are only a global transaction or a truncate, as in `apps/admin-example/tests/functional/dashkit/posts.spec.ts`.
   Freeze the clock before reading it. Tests do not depend on order.
5. **No sleeps.** Wait on `locator.waitFor()`, `waitForURL`, `waitForResponse`, or a condition poll. oxlint bans `waitForTimeout`.
   A fixed `setTimeout` is a sleep. Time comes from an injected `now` or the TZ helper, never a sleep.
6. **No unexpected console output.** `console.error` and `console.warn` fail the test unless that test calls `allowConsole(/pattern/)`.
   A browser page `console` error or `pageerror` fails it too. The pattern applies only to that test.
7. **A regression test for every bug fix.** The test fails without the fix.
   The PR names it, runs it on the parent commit, and pastes the failing output.
8. **Cover each layer the change has.** Include unit, functional, browser, and type where the change has that surface.
   The PR lists the named tests. A docs-only change says so.
9. **One behavior per test.** The name states it. No committed `.pin()`.
   A skipped test links an issue.

## Schema and action assertions

Import them from `@tzelonpulse/dashkit/testing`. They throw `AssertionError` from `node:assert` with `expected` and `actual` set, so Japa prints the diff. The package does not depend on `@japa/*` or `@adonisjs/*`. The helpers read the schema fields in [Architecture](architecture.md) (`columns`, `rows`, `values`, `meta.actions`, `meta.bulkActions`, `meta.disabledActions`, `layout`) and nothing else.

`id` on a row partial selects `row.id` and is not compared to a cell. A string id and a number id match when their text is the same, so Lucid and ApiSource rows use one helper. A missing row fails with `no row with id 7 (rows: 1, 2, 3)`.

```ts
import {
  assertActionAvailable,
  assertActionDisabled,
  assertActionFlash,
  assertActionHidden,
  assertActionRedirect,
  assertFieldVisible,
  assertFormHasField,
  assertRowsInclude,
  assertTableHasColumns,
} from '@tzelonpulse/dashkit/testing'

const table = response.inertiaProps.table
assertTableHasColumns(table, ['title', 'status'])
assertTableHasColumns(table, ['title', 'status', 'publishedAt'], { exact: true })
assertRowsInclude(table, [{ id: post.id, title: 'Hello', status: 'draft' }])

assertActionAvailable(table, 'delete', draft.id)
// (table, name, id, message?)
assertActionDisabled(table, 'delete', published.id, 'Only drafts can be deleted')
assertActionHidden(table, 'publish', published.id)
assertActionAvailable(table, 'bulkDelete')
assertActionHidden(table, 'export')

const schema = edit.inertiaProps.schema
assertFormHasField(schema, 'title')
assertFieldVisible(schema, 'publishedAt')
assertActionAvailable(schema, 'changeAuthor')
// (form, name, message?)
assertActionDisabled(schema, 'delete', 'Only drafts can be deleted')
assertActionHidden(schema, 'archive')

assertActionFlash(deleted, { success: /Post deleted/ })
assertActionRedirect(deleted, '/admin/posts')
assertActionFlash(denied, { error: 'Only drafts can be deleted' })
assertActionRedirect(denied, { back: true })
```

`assertTableHasColumns` checks that each key is present. `{ exact: true }` also checks order and that no extra column is present.

`assertRowsInclude` matches `row.values` by subset. It does not deep-equal the row. Without `id`, any row may match.

`assertFormHasField` and `assertFieldVisible` walk sections and repeater templates by `key`. Visible means the field's `visible` is true.

`assertActionAvailable`, `assertActionDisabled`, and `assertActionHidden` take a `TableSchema` or a `FormSchema`. On a table row, available means the name is in `meta.actions` or `meta.bulkActions` and in `row.actions`. Disabled means `row.disabledActions[name]` is set (and equals `message` when given) and the name is not in `row.actions`. Hidden means the name is in neither. On a form, the same three read `meta.actions` and `meta.disabledActions`: a disabled name stays in `meta.actions` and is not available. `assertActionDisabled` has two call shapes: `(table, name, id, message?)` and `(form, name, message?)`. A row id passed to the form shape is a type error.

A bulk action has no row. `assertActionAvailable(table, 'bulkDelete')` passes when the name is in `meta.bulkActions`. `assertActionHidden(table, name)` with no id passes when the name is not in that bulk list. A row action without an id fails and lists the row ids.

Action outcomes are the post-#65 Inertia contract: flash and redirect. There is no helper for a JSON `toast` or `refresh` body.

`assertActionFlash(response, { success?, error? })` reads `response.flashMessages()` for the `success` and `error` keys. A string must match exactly. A `RegExp` tests the text. When a followed Inertia visit has already consumed the session, the same keys are read from `body().props.flash`, which is what the layout toasts. A failure lists every flashed key.

`assertActionRedirect(response, '/admin/posts')` compares the redirect location in this order: the last followed redirect (`response.redirects()`), then the `Location` or `X-Inertia-Location` header, then the Inertia page `url`. A path with no `?` matches that pathname and ignores the query. A path with `?` matches the query too. `assertActionRedirect(response, { back: true })` compares that location to the request `Referer`, including the query. The server's `redirect().back()` uses that header.

An unknown action name stays a 404. Assert it with `response.assertStatus(404)`. A denial, a cancel, an unknown record, and an empty bulk selection flash `error` and redirect back.
