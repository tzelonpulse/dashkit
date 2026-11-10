# dashkit

Filament-inspired fullstack admin panel toolkit for **AdonisJS v7 + Inertia (React) + shadcn/Tailwind v4**.

The core idea: **a Resource is data, not code.** You write one declarative file per resource — data source, transformer, validator, form, table, filters, actions, navigation, authorization — and dashkit's server builds JSON schemas that a single generic React resolver renders. No per-resource React anywhere.

```ts
// app/admin/resources/post_resource.ts
export default defineResource({
  name: 'posts',
  nav: { group: 'Content' },
  authorize: bouncerPolicy(PostPolicy),
  source: new LucidSource(Post, { searchable: ['title'] }),
  transformer: PostTransformer,
  validator: postValidator, // raw vine.object() is fine
  form: () => [
    section('Content', { columns: 2 }, [
      field.text('title').span(2),
      field.select('status').options(statusOptions).reactive(),
      field.datetime('publishedAt').visibleWhen((get) => get('status') === 'published'),
      field.relation('authorId').searchable(),
      field.file('coverImage').accept(['image/png', 'image/jpeg']),
    ]),
  ],
  table: () => [column('title').sortable(), column('status').badge()],
  filters: () => [filter.select('status').options(statusOptions)],
  actions: () => [
    actions.delete<Post>(),
    actions.bulkDelete<Post>(),
  ],
})
```

Data sources are an interface, not an assumption: `LucidSource` (Lucid ORM) and `ApiSource`
(remote REST) drive **identical** CRUD/validation/pagination — everything below `source`
is byte-for-byte the same.

## Documentation

Full guides live in [`docs/`](docs/README.md) — getting started, resources, forms, tables, actions, data sources, authorization, navigation, uploads, and an [architecture deep-dive](docs/architecture.md) covering the schema contracts and extension points. Agents: start from [`llms.txt`](llms.txt).

## Repo layout

| Path | What |
|---|---|
| `packages/dashkit` | the library (server + client halves) |
| `apps/admin-example` | example admin app consuming dashkit (Lucid + API resources) |
| `apps/api-example` | plain JSON API app backing the `ApiSource` demo resource |
| `docs/filament-gap-analysis.md` | researched feature map vs Filament v5 |

## Using dashkit in another project

Nothing builds at install time. Commit the same git dependency everywhere, pinned to a tag (never `#release/dist`):

```bash
pnpm add git+ssh://git@github.com/ShiftSec/dashkit.git#v0.1.0
```

```json
"@shiftsec/dashkit": "git+ssh://git@github.com/ShiftSec/dashkit.git#v0.1.0"
```

`npm install` and `yarn add` take that same URL. HTTPS-only machines keep it and run `git config --global url."https://github.com/".insteadOf ssh://git@github.com/`. CI and Docker use a read-only deploy key. Stay on `0.x`: a minor bump may break. Upgrade by bumping the tag, then read the changelog. See [Getting started](docs/getting-started.md) and [Releasing](docs/releasing.md). GitHub Packages remains a second channel and still needs a token.

### Wiring it into an AdonisJS v7 + Inertia (React) app

1. **Provider + commands** — `adonisrc.ts`:
   ```ts
   providers: [/* … */, () => import('@shiftsec/dashkit/provider')],
   commands: [/* … */, () => import('@shiftsec/dashkit/commands')],
   ```
2. **Routes** — `start/routes.ts` (prefix, brand and middleware are yours):
   ```ts
   router.dashkit({ prefix: '/admin', brand: 'My Admin', middleware: middleware.auth() })
   ```
3. **Register resources** — preload file `start/dashkit.ts` (add to `adonisrc.ts` preloads):
   ```ts
   import dashkit from '@shiftsec/dashkit/services/main'
   import PostResource from '#admin/resources/post_resource'
   dashkit.register([PostResource])
   ```
4. **CSS** — in your Tailwind v4 entry:
   ```css
   @import 'tailwindcss';
   @import '@shiftsec/dashkit/theme.css';
   @source '../../node_modules/@shiftsec/dashkit/dist/client';
   ```
   Theming is CSS variables. Override them after the import, or run `node ace make:dashkit:theme ocean`. See [docs/theming.md](docs/theming.md).
   ⚠️ Don't ship global bare-element styles (`button { … }`, `input { … }`) — scope them;
   dashkit's components are stock shadcn and assume Tailwind preflight.
5. **Pages** — compose dashkit's page map into your Inertia resolver (`inertia/app.tsx` + `ssr.tsx`);
   a local page with the same name overrides dashkit's:
   ```tsx
   import { dashkitPages } from '@shiftsec/dashkit/client'

   resolve: (name) =>
     resolvePageComponent<ResolvedComponent>(
       [`./pages/${name}.tsx`, name],
       { ...dashkitPages, ...import.meta.glob<ResolvedComponent>('./pages/**/*.tsx') },
       Layout
     ),
   ```
6. **Vite** — the client is prebuilt, and React is still a peer. Force one React across the boundary:
   ```ts
   resolve: { dedupe: ['react', 'react-dom', '@inertiajs/react'] }
   ```
7. Scaffold a resource: `node ace make:dashkit:resource Post`

Peer requirements: `@adonisjs/core` ^7, `@inertiajs/react` ^3.4 (needs `@adonisjs/inertia` v5 + `@adonisjs/vite` v6 + Vite 8), React 19, VineJS 4, Tailwind v4. `@adonisjs/lucid` is optional (only for `LucidSource`).

## Feature surface

Resources (list/create/edit/view/delete) · 12 field types (text, textarea, select, datetime,
relation-select with async search, file uploads with token/promote/TTL lifecycle, repeater,
checkbox, toggle, radio, checkbox-list, hidden) · sections & spans · server-side `visibleWhen`
+ reactive partial reloads · VineJS-derived client hints · tables with sort/search/filters/
pagination · row + bulk actions (per-record authorization) · confirm & modal-form actions with
JSON `ActionResult` · infolist view pages · navigation with groups & live badges · Bouncer-style
authorization (`bouncerPolicy`) · flash toasts · Ace generator.

See `docs/filament-gap-analysis.md` for the roadmap vs Filament.

## Development

```bash
pnpm install
pnpm --filter @shiftsec/dashkit test                # library unit tests (38)
cd apps/admin-example
node ace tuyau:generate                   # registry; no .env required (build does this too)
cp .env.example .env && node ace generate:key
node ace test                             # functional + browser (69); products stub starts itself
PORT=3334 node ace serve --hmr            # admin app (3333 may be taken)
cd apps/api-example && node ace serve     # API app on :3335, for the dev ProductResource
```

Browser tests need Chromium: `pnpm --filter admin-example exec playwright install --with-deps chromium`. Full setup, including `API_EXAMPLE_URL`, is in [docs/testing.md](docs/testing.md).

Login for the example app: `admin@example.com` / `password` (after `node ace migration:run && node ace db:seed`).
