# Tables

The resource's `table: () => ColumnDef[]` declares the index page. The server compiles it — with the current page/sort/search/filters from the query string — into a `TableSchema`; the generic index page renders it. Everything is **server-driven and URL-addressable**: the URL is shareable state.

## Columns

```ts
import { column } from 'dashkit'

table: () => [
  column('title').sortable(),
  column('status').badge({ colors: { draft: 'gray', published: 'success' } }),
  column('featured').boolean(),
  column('visibility').icon({
    map: { public: 'globe', members: 'users', private: 'lock' },
    colors: { public: 'success', members: 'info', private: 'danger' },
  }),
  column('coverImage').label('Cover').image({ size: 40, rounded: true }),
  column('price').money('USD'),
  column('stock').number({ decimals: 0 }),
  column('publishedAt').label('Published at').dateTime().sortable(),
]
```

| Chainable | Effect |
|---|---|
| `.label('…')` | header text (default: humanized key) |
| `.sortable()` | clickable header; sort key validated server-side against sortable columns |
| `.badge({ colors? })` | cell renders as a badge; optional value → color map |
| `.boolean()` | check / x icon with accessible name Yes / No |
| `.number({ decimals?, locale? })` | `Intl.NumberFormat` |
| `.money(currency, { locale? })` | `Intl.NumberFormat` currency style |
| `.icon({ map, colors? })` | value → any Lucide icon, loaded on demand |
| `.image({ size?, rounded? })` | thumbnail; stored keys become file URLs |
| `.dateTime()` | cell renders as a localized date-time |

Kind setters are exclusive: the last call wins and replaces any previous format. `column('x').badge().money('USD')` is a money column. Combining styles (a badge that is also money) is a later slice.

Cell values come from the transformer's output — a column's `key` must be a key the transformer emits. Formatting happens in the cell renderer, not in the data source, so a Lucid decimal string and an ApiSource numeric string render the same way. `null` renders as "—".

### Colors

`colors` values are the named set or a hex color, not Badge variant names:

`'gray' | 'primary' | 'success' | 'warning' | 'danger' | 'info' | '#rrggbb'`

```ts
column('status').badge({
  colors: { draft: 'gray', published: 'success', archived: '#7c3aed' },
})
```

`gray` uses the secondary badge (the look a badge column has always used). A value with no entry in `colors`, and a `.badge()` with no map at all, also use that secondary look. `success`, `warning`, and `info` are semantic badge variants backed by tokens in `theme.css` (including dark mode). `primary` maps to the existing default badge, `danger` to `destructive`. A `#rgb` or `#rrggbb` value is painted on that one badge or icon. `.badge()` and `.icon()` throw when the column is defined if a color is neither a name nor a hex. Badge text is whichever of white and near-black has the higher WCAG contrast against the hex. A hex icon is plain colored text with no contrast fallback and uses the same hex in light and dark mode, so a dark hex such as `#1e1b4b` can disappear in dark mode; theme-aware colors are planned in #39.

### Boolean

`true` / `false`, `1` / `0`, and the strings `"true"` / `"false"` / `"1"` / `"0"` render a lucide check or x. The icon's accessible name is "Yes" or "No". Anything else is shown as text. `null` is "—".

### Number and money

```ts
column('stock').number({ decimals: 0 })
column('price').money('USD')
column('price').money('EUR', { locale: 'de-DE' })
```

`1234.5` and `"1234.50"` both render as `$1,234.50` for `money('USD')`. A value that is not numeric is shown unchanged (`Number('')` is not treated as 0).

`.number()` and `.money()` build that `Intl.NumberFormat` when the column is defined, not when a cell renders. An invalid currency (`usd1`), an invalid locale tag (`en_US`), or `decimals` outside the range Intl accepts (`-1`) throws immediately. The error names the column and the bad option, the same way `.icon()` rejects an unknown icon. A valid formatter is cached and reused for every cell — not built once per cell. When `locale` is omitted the formatter uses `DEFAULT_COLUMN_LOCALE` (`en-US`), not `navigator.language`, so the output does not depend on the machine.

### Icon

`map` values are any Lucide icon name (`globe`, `zoom-in`, …). The type is Lucide's `IconName`, so a literal typo fails typecheck. `.icon()` also checks the name against Lucide's `iconNames` list when the column is defined, so a name from a variable or a cast throws then — the error names the column and the icon. The client loads that one icon through `lucide-react/dynamic`. While the chunk loads, the cell keeps a fixed `size-4` box. A value with no map entry renders as text. Boolean cells still use the `check` and `x` icons directly.

### Image

```ts
column('coverImage').label('Cover').image({ size: 40, rounded: true })
```

`size` defaults to 40 and `rounded` to false. `buildTable` resolves image-column values with `resolveFileUrl` — the same helper the file field uses for `valuePreviewUrl`:

- a storage key becomes `` `${prefix}/files/${key}` ``
- `http://` and `https://` URLs, and paths that start with `/`, pass through
- `null`, `''`, and temp tokens (`upl_…`) become `null` (the cell shows "—")

Only columns whose kind is `image` are rewritten, and the key list is computed once per table. Relation managers use `buildTable`, so their image columns resolve the same way. The rendered `<img>` uses the column label as `alt`.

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
