# Tables

The resource's `table: () => ColumnDef[]` declares the index page. The server compiles it — with the current page/sort/search/filters from the query string — into a `TableSchema`; the generic index page renders it. Everything is **server-driven and URL-addressable**: the URL is shareable state.

## Columns

```ts
import { column } from 'dashkit'

table: () => [
  column('title').sortable(),
  column('status').badge(),
  column('publishedAt').label('Published at').dateTime().sortable(),
]
```

| Chainable | Effect |
|---|---|
| `.label('…')` | header text (default: humanized key) |
| `.sortable()` | clickable header; sort key validated server-side against sortable columns |
| `.badge()` | cell renders as a badge |
| `.dateTime()` | cell renders as a localized date-time |

Cell values come from the transformer's output — a column's `key` must be a key the transformer emits.

## Sort, search, pagination

- Header click toggles `?sort=title&dir=asc|desc`. Only keys declared `.sortable()` are accepted (query params are user input).
- The search box (debounced) sets `?q=…` → `source.list({ search })`. Which columns search covers is **source** config (e.g. `LucidSource`'s `searchable: ['title', 'body']`).
- `?page=` and `?perPage=` (max 100, default 15) paginate. `total` always comes from the source across the whole dataset — real pagination even for API-backed resources.

## Filters

```ts
import { filter } from 'dashkit'

filters: () => [
  filter.select('status').options([
    { value: 'draft', label: 'Draft' },
    { value: 'published', label: 'Published' },
  ]),
]
```

Each filter renders a labeled select beside the search box ("Status: All ▾"). Applied values travel as `?filter[status]=draft` (bracket notation — namespaced so filter keys can't collide with `page`/`sort`/`q`), are validated against the declared filters, and reach the source as `ListParams.filters` — intent for the source to interpret (Lucid → `where`, API → upstream query params).

## Row actions & bulk selection

- **Row actions**: confirm-style actions from the resource. A row renders one only when `row.actions` includes its name. Form-modal actions need a record in scope, so they appear on the record's pages instead. View renders when `row.abilities.view` is true; Edit when `row.abilities.update` is true. The Actions column stays even when a row has nothing to show.
- **Bulk actions**: declaring any `action(...).bulk()` adds a checkbox column + select-all. Selecting rows reveals a bulk bar ("N selected") with the bulk actions. See [actions](actions.md#bulk-actions) — per-record authorization skips unauthorized rows rather than failing the batch.

## Abilities on the table

`TableSchema.meta.abilities.create` (from the resource's `authorize` hook) hides the New button when creation is denied; `viewAny` gates the whole page (403) and the nav entry.

`meta.abilities.update` and `meta.abilities.delete` are table-level hints: they are true when the table is not read-only, meaning a row *may* allow that ability. They are not "every row allows this".

Each row carries its own decision, next to `values` (never inside them, so a transformer key can't collide):

```ts
interface TableRow {
  id: string | number
  values: Record<string, unknown>
  abilities: { view: boolean; update: boolean; delete: boolean }
  actions: string[] // row-action names allowed for this record
}
```

The server computes that per row: `can('view' | 'update' | 'delete', record)` plus `isActionAllowed` for each confirm-style row action (the ability, then `.visible()`, then not `.hidden()`). A read-only table — a relation manager on a view page — still asks `can('view', row)` and forces `update` and `delete` to false with `actions: []`, so View can remain while Edit and row actions cannot. On the owner's edit page the embedded table uses the **child** resource's hook for every ability.

Denied actions are hidden. A disabled button with the denial reason is a later slice. If a row action still returns 403 (the record or the policy changed after render), the client shows an error toast and re-fetches the table.
