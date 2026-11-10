# Getting started

Prerequisites: an **AdonisJS v7** app with **Inertia (React)** — specifically `@adonisjs/inertia` v5 (Inertia v3 protocol), `@adonisjs/vite` v6, Vite 8, React 19, Tailwind v4, VineJS 4. The `apps/admin-example` app in this repo is a working reference for every step below.

## 1. Install

Install from git. The package on the tag is already built. Nothing runs at install time, and it does not belong in `onlyBuiltDependencies`. Commit the same dependency in every environment (a laptop, CI, and Docker):

```bash
pnpm add git+ssh://git@github.com/ShiftSec/dashkit.git#v0.1.0
```

```bash
npm install git+ssh://git@github.com/ShiftSec/dashkit.git#v0.1.0
```

```bash
yarn add git+ssh://git@github.com/ShiftSec/dashkit.git#v0.1.0
```

```json
"@shiftsec/dashkit": "git+ssh://git@github.com/ShiftSec/dashkit.git#vX.Y.Z"
```

Pin a tag (`#vX.Y.Z`). Always a tag, never `#release/dist`. The `release/dist` branch moves on every publish, so a branch pin is not a version.

The package stays on `0.x` until the API is stable. A minor bump may break.

### HTTPS-only checkouts

Keep the `git+ssh` spec above. If the machine has HTTPS credentials (GitHub CLI or a credential helper) and no SSH key, add this once:

```bash
git config --global url."https://github.com/".insteadOf ssh://git@github.com/
```

Git then fetches that URL over HTTPS. The committed dependency does not change.

### Upgrade

Bump the tag on purpose, install again, then read the changelog for that version (`CHANGELOG.md` on the tag):

```bash
pnpm add git+ssh://git@github.com/ShiftSec/dashkit.git#v0.2.0
```

Use the same URL with `npm install` or `yarn add`. Do not float past a tag you have not read. Until `1.0`, a minor bump may change or remove exports.

### CI and Docker installs

A laptop can use the developer's own GitHub login. CI, the Docker image build, and a Cursor cloud agent have no personal login. shift-platform's `GITHUB_TOKEN` cannot read `ShiftSec/dashkit` contents. Use a read-only deploy key on `ShiftSec/dashkit`, stored as a secret in the consumer repo. The dependency spec stays `git+ssh://git@github.com/ShiftSec/dashkit.git#vX.Y.Z`.

GitHub Actions, with the private key in `DASHKIT_DEPLOY_KEY`:

```yaml
- uses: webfactory/ssh-agent@e83874834305fe9a4a2997156cb26c5de65a8555 # v0.10.0
  with:
    ssh-private-key: ${{ secrets.DASHKIT_DEPLOY_KEY }}
- run: pnpm install --frozen-lockfile
```

`pnpm install` reads `git+ssh://git@github.com/ShiftSec/dashkit.git#vX.Y.Z` from `package.json`. The agent holds the key for that step.

Docker BuildKit. The host agent must already have the key (`ssh-add`), then:

```bash
docker build --ssh default .
```

```dockerfile
# syntax=docker/dockerfile:1
FROM node:24
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=ssh pnpm install --frozen-lockfile
```

A GitHub App is the later path, once several private repos have to be read or the token has to be short-lived and audited. An installation token replaces the deploy key. The dependency spec stays the same. This repo does not mint an app.

GitHub Packages remains a second channel. It still needs a `read:packages` token and `.npmrc`. Prefer the git URL above. Registry setup is in [Releasing](releasing.md).

## 2. Register the provider and commands

```ts
// adonisrc.ts
providers: [
  // …existing providers
  () => import('@shiftsec/dashkit/provider'),
],
commands: [
  // …existing commands
  () => import('@shiftsec/dashkit/commands'),
],
```

## 3. Mount the routes

```ts
// start/routes.ts
router.dashkit({
  prefix: '/admin',            // all dashkit routes live under this
  brand: 'My Admin',           // shown at the top of the sidebar
  middleware: middleware.auth() // your auth — dashkit ships none
})
```

This mounts every route dashkit needs (CRUD pages, relation options, actions, uploads). See [architecture](architecture.md#http-endpoints) for the full route table.

## 4. Register resources (events-style preload)

```ts
// start/dashkit.ts  — add to adonisrc.ts `preloads`
import dashkit from '@shiftsec/dashkit/services/main'
import PostResource from '#admin/resources/post_resource'

dashkit.register([PostResource])
```

Convention: resource definitions live in `app/admin/resources/`. Add the import alias to `package.json`:

```json
"imports": { "#admin/*": "./app/admin/*.js" }
```

## 5. CSS

Dashkit ships the client as prebuilt JavaScript. **Your** Tailwind scans it. In your CSS entry:

```css
@import 'tailwindcss';
@import '@shiftsec/dashkit/theme.css';                       /* shadcn design tokens */
@source '../../node_modules/@shiftsec/dashkit/dist/client';   /* scan the prebuilt client */
```

Theme by overriding the CSS variables from `theme.css`, or scaffold a named theme with `node ace make:dashkit:theme ocean`. Defaults live in `@layer base`, so a later override wins. See [Theme dashkit in 5 minutes](theming.md).

> **Important:** don't ship global bare-element CSS (`button { … }`, `input { … }`). Dashkit's components are stock shadcn and assume only Tailwind's preflight. Scope any legacy element styles under a class.

## 6. Pages

Dashkit renders two Inertia components: `dashkit/form` and `dashkit/index`. Compose its page map into your resolver — in both `inertia/app.tsx` and `inertia/ssr.tsx`:

```tsx
import { dashkitPages } from '@shiftsec/dashkit/client'

resolve: (name) =>
  resolvePageComponent<ResolvedComponent>(
    [`./pages/${name}.tsx`, name],   // local page first → override mechanism
    { ...dashkitPages, ...import.meta.glob<ResolvedComponent>('./pages/**/*.tsx') },
    Layout
  ),
```

Creating a local `pages/dashkit/form.tsx` overrides dashkit's page entirely.

## 7. Vite

React, React DOM, and `@inertiajs/react` are peers. Force a single instance:

```ts
// vite.config.ts
resolve: {
  dedupe: ['react', 'react-dom', '@inertiajs/react'],
}
```

## 8. First resource

```bash
node ace make:dashkit:resource Post
```

This scaffolds `app/admin/resources/post_resource.ts` with the full skeleton (source, transformer, validator, form, table) and reminds you to register it in `start/dashkit.ts`. Fill in the blanks — see [Resources](resources.md) — and visit `/admin/posts`.

A page that is not a resource (settings, a report) is `node ace make:dashkit:page Settings`. See [Custom pages](pages.md).

The panel root is a dashboard of stat cards: `node ace make:dashkit:widget DraftPosts`, then `dashkit.dashboard([...])`. `GET /admin` renders it. See [Dashboards](dashboard.md).

## Toasts (optional but expected)

Dashkit flashes `"Post saved"`-style messages through the session (`success` key). If your Inertia middleware shares flash messages and your layout renders them (the Adonis starter does both, via sonner), save/create/delete toasts work out of the box. Without sessions, dashkit degrades silently.
