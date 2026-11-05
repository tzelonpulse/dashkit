# Running the tests

## Run

Node.js 24 and pnpm 10. `pnpm install --frozen-lockfile` compiles `packages/dashkit` (`prepare`). Browser tests need Chromium. The admin app validates `APP_KEY`, so copy `.env.example` and generate a key before `node ace test`. Nothing needs `node ace serve`.

```bash
pnpm install --frozen-lockfile
pnpm --filter admin-example exec playwright install --with-deps chromium
cd apps/admin-example && cp .env.example .env && node ace generate:key
```

| Layer | Whole suite | One file |
|---|---|---|
| Unit | `pnpm --filter dashkit test` | `pnpm --filter dashkit test -- --files <f>` |
| API example | `pnpm --filter api-example test` | the same command |
| Functional | `cd apps/admin-example && node ace test` | `node ace test --files <f>` from `apps/admin-example` |
| Browser | the same `node ace test` | `node ace test --files <f>` from `apps/admin-example` |
| Type | `pnpm --filter admin-example typecheck` | the same command compiles `tests/types/` |

`<f>` is the test file path inside that package, for example `tests/filters.spec.ts` or `tests/functional/dashkit/posts.spec.ts`. `pnpm test` at the repo root runs the dashkit unit suite, `pnpm --filter api-example test`, and then `node ace test`.

GitHub Actions runs those suites on pull requests and on pushes to `master`. `apps/admin-example/tmp/.gitkeep` stays committed so SQLite has a directory.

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
