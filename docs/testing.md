# Running the tests

Two suites, both expected green on a fresh clone after the commands below.

| Suite | Command | Expected |
|---|---|---|
| `packages/dashkit` unit | `pnpm --filter dashkit test` | 101 passed |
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
