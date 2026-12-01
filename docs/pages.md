# Custom pages

A resource is data: one declarative file, one generic React resolver. A custom page is the escape hatch for app React — settings, a report, a tool — that still lives in the panel. Dashkit owns the route, the sidebar entry, authorization, and the chrome. The app owns the component and the data loader. Pages do not use a `DataSource`.

## Define

```ts
import { bouncerPolicy, definePage } from '@tzelonpulse/dashkit'
import SettingsPolicy from '#policies/settings_policy'

export default definePage({
  slug: 'settings', // default: kebab-case of title
  title: 'Settings', // nav label, heading, and document title
  subheading: 'Workspace preferences',
  component: 'admin/settings', // Inertia page name, resolved by the app
  nav: { group: 'System', sort: 90 }, // same NavConfig as resources
  authorize: bouncerPolicy(SettingsPolicy), // ability "access" → SettingsPolicy.access(user)
  props: async () => ({
    siteName: 'Dashkit Demo', // JSON-safe. Runs only after access is allowed.
  }),
})
```

```tsx
import { PanelPage, type PageProps } from '@tzelonpulse/dashkit/client'

export default function Settings({ page, nav, siteName }: PageProps<{ siteName: string }>) {
  return (
    <PanelPage page={page} nav={nav}>
      <p>Site name: {siteName}</p>
    </PanelPage>
  )
}
```

Register it beside resources. Order in this array is the default sidebar order across both kinds.

```ts
dashkit.register([PostResource, CommentResource, ProductResource, SettingsPage])
```

`definePage` checks the slug. It must match `^[a-z0-9]+(?:-[a-z0-9]+)*$`. A title of `Site Settings` becomes `site-settings`. `register()` then rejects a slug that matches a resource name, another page, or the reserved segments `uploads` and `files`. A second resource with the same name throws too. The error names both sides.

`registry.get()`, `has()`, and `all()` stay resource-only. Pages are `registry.page(slug)` and `registry.pages()`.

## Route

`GET /admin/settings` is the existing `GET :prefix/:resource` route. `handleIndex` looks up a page first and renders it. Nothing is added to the route table.

The Inertia props are `{ page, nav, ...loaderProps }`:

```ts
interface PageSchema {
  slug: string
  url: string
  title: string
  heading: string
  subheading?: string
}
```

A loader key named `page` or `nav` throws. Those names belong to dashkit.

`/admin/settings/create` and `/admin/settings/1` are not the page. They fall through to the resource handlers. `registry.has()` is false for a page slug and for any other unknown name, and that lookup throws Adonis's not-found exception. Both URLs are a 404 with the same body.

`PanelPage` composes `AdminShell`. It sets the document title with Inertia's `<Head title={page.title} />`, then renders the heading, the optional subheading, and `children`. The app's `createInertiaApp({ title })` callback still runs, so the browser title may gain a suffix. There is no per-page resolver inside dashkit.

## Authorization

`authorize` is the same `AuthorizeHook` resources use, called with ability `'access'` and no record. No hook means the page is allowed.

A denial does two things: the item is omitted from `nav` on every panel page, and a direct GET returns `403` `{ message }`. The loader does not run. The fallback text is `Not authorized to access page "settings"`. A policy message replaces it, the same way a resource denial does.

```ts
export default class SettingsPolicy extends BasePolicy {
  access(user: User) {
    return user.email === 'admin@example.com'
      ? true
      : AuthorizationResponse.deny('Only admins can open settings')
  }
}
```

A host without `ctx.bouncer` fails closed, because `bouncerPolicy` does. `nav.hidden: true` removes the item from the menu and leaves the URL routable.

`navProps` and `handlePage` share one memoized `access` call per request (`page:<slug>`). Resource `viewAny` checks are a separate key.

## Linking

`url()` reads the panel prefix when you call it, not when the page was defined. `router.dashkit({ prefix })` sets that prefix at boot, after `definePage` has run. Calling `url()` before `register()` throws.

```ts
SettingsPage.url() // '/admin/settings'
SettingsPage.url({ tab: 'billing' }) // '/admin/settings?tab=billing'
```

The query is encoded with `URLSearchParams`. `null` and `undefined` values are dropped. An empty query returns the path with no `?`.

## Loader cost

`props(ctx)` runs once on a full render, after authorization. Cache a slow loader in the app.

An Inertia partial reload (`router.reload({ only: [...] })`) still executes the loader on the server. Inertia only picks the requested props out of the result afterwards. When a value should wait until the client asks for it, return an Inertia helper from `props` as its own top-level key. AdonisJS only detects those helpers at the top level of the object passed to `inertia.render`:

```ts
props: ({ http }) => ({
  siteName: 'Dashkit Demo',
  metrics: http.inertia.optional(async () => computeMetrics()),
  audit: http.inertia.defer(async () => loadAudit(), 'settings'),
})
```

`optional` runs when a partial reload lists that key. `defer` loads after the first paint. The client reads a deferred prop with `<Deferred>` from `@inertiajs/react`. See the [AdonisJS Inertia data-loading guide](https://docs.adonisjs.com/guides/frontend/inertia).

## Generator

```bash
node ace make:dashkit:page Settings
```

This writes `app/admin/pages/settings_page.ts` and `inertia/pages/admin/settings.tsx`. If either file already exists, the command writes nothing and exits with code 1. Register the export in `start/dashkit.ts`.

## Example

`apps/admin-example` registers a Settings page under **System**. `SettingsPolicy.access` allows `admin@example.com` and denies everyone else. The example app has no role column, so that address is the stand-in for an admin. The page shows the loader's `siteName`.

## Follow-ups

These fields are accepted and stored so a later change can read them. This slice does not render or route them.

- `headerActions` — the page action endpoint will be `POST :prefix/:slug/actions/:name`. That route currently resolves through `registry.get`, so the follow-up adds a page branch there the same way `handleIndex` does.
- `headerWidgets` and `footerWidgets` — the panel dashboard is `dashkit.dashboard` ([Dashboards](dashboard.md)). Widgets on an individual page are still not rendered.
- `nav.icon` — after nav icons land on `NavConfig`.

Dashkit form schemas on a page (a settings form built from `field.*`) are not part of this seam.
