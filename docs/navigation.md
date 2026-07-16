# Navigation

The sidebar is **derived from the resource registry** — register a resource, it appears. Per-resource `nav` config controls label, grouping, order, and a live badge; `router.dashkit({ brand })` names the panel.

## Config

```ts
export default defineResource<Comment>({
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
- **Authorization-aware**: resources whose `viewAny` ability fails for the current user are dropped from the menu entirely (see [authorization](authorization.md)).
- **Active state** is computed client-side by URL prefix — `/admin/posts` stays highlighted on `/admin/posts/7/edit`.
- Groups render in first-appearance order (after sorting items); ungrouped items lead.

## The shell

The `AdminShell` client component renders the sidebar around dashkit's pages, and degrades to a plain container when no `nav` prop is present. It's exported from `dashkit/client` if you want to wrap your own custom pages in the same chrome:

```tsx
import { AdminShell } from 'dashkit/client'

export default function MyCustomPage({ nav }) {
  return <AdminShell nav={nav}>…</AdminShell>
}
```
