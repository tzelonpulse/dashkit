# Getting started

Prerequisites: an **AdonisJS v7** app with **Inertia (React)** — specifically `@adonisjs/inertia` v5 (Inertia v3 protocol), `@adonisjs/vite` v6, Vite 8, React 19, Tailwind v4, VineJS 4. The `apps/admin-example` app in this repo is a working reference for every step below.

## 1. Install

`@shiftsec/dashkit` is on GitHub Packages (`npm.pkg.github.com`). The tarball is already built. `pnpm add` does not compile it, and it does not belong in `onlyBuiltDependencies`.

`.npmrc` next to the app (or the workspace root):

```
@shiftsec:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

Locally, `GITHUB_TOKEN` is a classic personal access token with `read:packages`. In GitHub Actions, it is the workflow `GITHUB_TOKEN` with `packages: read`. That token can install the package only after an admin grants the consumer repository access under the package's **Manage Actions access**. `ShiftSec/shift-platform` is the first consumer. The steps are in [Releasing](releasing.md#manual-post-publish-checklist).

```bash
pnpm add @shiftsec/dashkit@^0.1.0
```

The package stays on `0.x` until the API is stable. A minor bump may break. See [Upgrading](releasing.md#upgrading).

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

Theme by overriding the CSS variables from `theme.css` (`--primary`, `--radius`, …).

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
