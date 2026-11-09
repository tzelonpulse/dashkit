# Navigation

The sidebar is **derived from the registry** — register a resource or a [custom page](pages.md), and it appears. `nav` config controls label, grouping, order, and a live badge; `router.dashkit({ brand })` names the panel. Resources and pages share one list, sorted by `sort` and then registration order.

## Config

```ts
export default defineResource({
  name: 'comments',
  nav: {
    label: 'Comments',        // default: humanized resource name
    group: 'Content',         // items with the same group render under a heading
    sort: 2,                  // menu position (default: registration order)
    hidden: false,            // true → never in the menu (still routable)
    badge: async () => {      // server closure, re-computed per full page render
      const pending = await pendingCount()
      return pending > 0 ? pending : null   // null/undefined → no badge
    },
  },
  // …
})
```

```ts
// start/routes.ts
router.dashkit({ prefix: '/admin', brand: 'Dashkit Demo', middleware: middleware.auth() })
```

## Behavior

- **NavSchema is server-built** and attached to every full page render as the `nav` Inertia prop. Reactive partial reloads (`only: ['schema']`) skip it — the sidebar never adds weight to form reactivity.
- **Badges are live**: the closure runs on every full render, so a moderation count updates the moment an approval action refreshes the page. Return `null` to hide the badge at zero.
- **Authorization-aware**: resources whose `viewAny` ability fails, and pages whose `access` ability fails, are dropped from the menu entirely (see [authorization](authorization.md)).
- **Active state** is computed client-side by URL prefix — `/admin/posts` stays highlighted on `/admin/posts/7/edit`. An item with `exact: true` matches only its own path.
- Groups render in first-appearance order (after sorting items); ungrouped items lead.

## Dashboard

Registering `dashkit.dashboard([...])` pins a **Dashboard** item first, before `sort` and registration order. It is not a sortable entry. It is active only on an exact match of `GET /admin`, so opening Posts does not leave Dashboard highlighted. The item is omitted when no dashboard is registered. `GET /admin` then redirects to the first item in this list that the user can see. When the user can see nothing, the URL renders an empty dashboard that says nothing is available yet, with status 200. See [Dashboards](dashboard.md).

## Custom pages

A page that is not a resource — settings, a report, a tool — is a `definePage`. It joins this same sidebar. See [Custom pages](pages.md).

## The shell

`AdminShell` renders the sidebar and degrades to a plain container when no `nav` prop is present. Custom pages get that chrome from `PanelPage`, which composes `AdminShell`.
