# Architecture

How dashkit actually works — the contracts, the flows, and the extension points. If you're modifying or extending the library, start here. Source of truth for every shape: `packages/dashkit/src/schema/types.ts`, `schema/table_types.ts`, `schema/nav_types.ts`, `actions.ts`, `data_source/types.ts`.

## The bet

A Resource is **data**. The server compiles a declarative definition into JSON schemas; one generic client resolver renders them. Consequences:

- Adding a field type grows the surface **linearly**: one server node descriptor + one input renderer + one display entry. Nothing else changes.
- All conditional logic (`visibleWhen`, badges, abilities) runs server-side as real closures — nothing is ever compiled to a client rule DSL.
- The client is intentionally thin: it renders schemas, holds form state, and reports interactions back over ordinary Inertia/HTTP.

## Request → render flow (edit page)

```
GET /admin/posts/7/edit
  └─ router macro → handleEdit(ctx, registry)
       ├─ registry.get('posts')            ← resources registered in start/dashkit.ts
       ├─ resource.source.find(7)          ← Lucid OR API, same call
       ├─ authorize('update', record)      ← 403 gate
       ├─ buildForm(resource, { operation:'edit', record, input?, can })
       │    ├─ resource.serialize(record)  ← transformer → JSON-safe value map
       │    ├─ deriveHints(validator)      ← Vine toJSONSchema → required/min/max
       │    ├─ walk form() defs → nodes    ← visibleWhen evaluated HERE
       │    └─ meta: submit url, reloadOn, abilities, filtered ActionSpecs
       └─ inertia.render('dashkit/form', { schema, nav })
            └─ client ResourceFormPage → NodeResolver → FIELD_REGISTRY[node.type]
                 a `type: 'custom'` node calls resolveField / resolveEntry instead
```

**Reactive round-trip:** a change to a field in `meta.reloadOn` fires `router.reload({ only: ['schema'], data: currentValues })` — a GET back to the same URL with form state as query params. `handleEdit` passes them as `input`; `visibleWhen` re-evaluates against them; Inertia swaps only the `schema` prop. Local form state (React) survives.

## The schema contracts

### FormSchema (abridged)

```jsonc
{
  "resource": "posts",
  "operation": "edit",                  // create | edit | view
  "record": { "id": 7 },                // null on create
  "layout": [
    { "type": "section", "key": "content", "label": "Content", "columns": 2,
      "children": [
        { "type": "text", "key": "title", "label": "Title", "span": 2,
          "value": "Hello", "visible": true, "reactive": false,
          "validation": { "required": true, "maxLength": 255 } },
        { "type": "select", "key": "status", "options": [/*…*/],
          "value": "draft", "reactive": true, /*…*/ },
        { "type": "relation-select", "key": "authorId", "value": 7,
          "valueLabel": "Jordan Vaz",   // server-resolved — first paint shows a name
          "source": { "endpoint": "/admin/posts/rel/authorId", "minChars": 1, "debounceMs": 250 },
          /*…*/ }
      ] }
  ],
  "meta": {
    "submit": { "method": "put", "url": "/admin/posts/7" },
    "reloadOn": ["status"],             // keys that trigger the reactive reload
    "abilities": { "update": true, "delete": false },
    "actions": [ /* ActionSpec[] — hidden actions omitted; disabled ones stay, named in disabledActions.
                    A record-page form is SchemaNode[]. A table form is 'lazy' plus formUrl. */ ],
    "disabledActions": { "delete": "Only drafts can be deleted" }
  }
}
```

Invariants: a field `key` is unique across the form and maps 1:1 to a transformer field + validator field. Repeater templates are a separate scope, so a row field may reuse a parent key. Layout keys are unique among siblings (`duplicate field key "…" in form()` and `duplicate layout key "…" in form()`). A tabs key is unique across the whole form, not just its parent. A keyless `tabs()` takes the next `tabs-<n>` from one counter, in declared order, including tabs nested inside a tab. The same explicit key twice throws `duplicate tabs key "…"`. The counter runs while the form is built and does not write the key back onto the definition. `value` is always the serialized value (never a model) and layout nodes never carry one; `visible`/`options`/`validation` are server-computed every render — the client never infers them; `validation` is advisory (the server re-validates on submit regardless).

### Layout nodes

`LayoutNode` is `SectionNode | TabsNode | TabNode | GridNode | FieldsetNode`. A `TabNode` is only built as a child of a `TabsNode` (`tabs()` accepts `TabDef[]` only).

```ts
type TabsNode = { type: 'tabs'; key: string; children: TabNode[] }
type TabNode = {
  type: 'tab'
  key: string
  label: string
  icon?: string
  badge?: string | number
  children: SchemaNode[]
}
type GridNode = {
  type: 'grid'
  key: string
  columns: { default?: number; sm?: number; md?: number; lg?: number; xl?: number }
  children: SchemaNode[]
}
type FieldsetNode = {
  type: 'fieldset'
  key: string
  label: string
  columns?: number | GridNode['columns']
  children: SchemaNode[]
}
```

`section` and `fieldset` `columns` are a number or that same map. Inactive tabs stay mounted and hidden, so their values and errors are already on the page. Fields must not set a native `required` attribute. They use `aria-invalid` and `maxLength`. A native `required` input inside a hidden tab blocks submit with "invalid form control is not focusable".

The edit page keeps one map from each tabs node's key to the active tab key and passes it through context. Those keys are unique for the form, so two tabs sets do not share an entry. The page remounts only when the submit URL changes, so the active tab survives a reactive reload. When submit fails and the active tab has no errors, `onError` selects the first tab in declared order for which `nodeHasErrors` is true, including tabs nested inside other layouts.

### TableSchema (abridged)

`TableColumn` is a discriminated union on `kind`. `text`, `badge`, `datetime`, and `boolean` are valid with no `format` (`badge` may carry one). `number`, `money`, `icon`, and `image` always include `format`.

```ts
type TableColumn =
  | { kind: 'text' }
  | { kind: 'datetime' }
  | { kind: 'boolean' }
  | { kind: 'badge'; format?: { colors?: Record<string, ColumnColor> } }
  | { kind: 'number'; format: { decimals?: number; locale?: string } }
  | { kind: 'money'; format: { currency: string; locale?: string } }
  | { kind: 'icon'; format: { map: Record<string, IconName>; colors?: Record<string, ColumnColor> } }
  | { kind: 'image'; format: { size: number; rounded: boolean } }
  | { kind: 'custom'; component: string; props: JsonObject }
// every variant also has key, label, sortable
// optional toggleable?: { hiddenByDefault: boolean }
// boolean may carry format: { trueLabel?, falseLabel?, nullLabel?, colors? }
```

`.toggleable()` is the only writer of `toggleable`. `hiddenByDefault: false` is the value when the call omits the option, and the property is absent when the column never called it. The server still sends the column and its cells. The client hides a toggleable column when its resolved visibility is `false`. Row actions and the bulk checkbox are not columns.

`TableSchema.summaries` is optional:

```ts
summaries?: Record<columnKey, Array<{ kind: 'sum' | 'avg' | 'count'; label: string; value: number | null }>>
```

It is present only when the resource called `.summarize()` and the source implements `aggregate`. The values are the filtered query, not the current page. `null` is an empty sum or average. The client renders that as an em dash, formats sum and average with the column's formatter (money keeps its currency), and formats count as a plain integer. `count` is `COUNT(column)` and skips nulls. `Number()` is not exact above 2^53. ApiSource has no `aggregate` yet, so the key is omitted and there is no summary row. Per-page summaries and per-group summaries are not in this schema. Summaries stay the filtered total while a group is active.

`ListParams.group` is `{ key: string; dir: 'asc' | 'desc'; preload?: string }`, beside `sort`, not folded into it. `dir` defaults to `asc`. `preload` is the relation for this request, copied from the applied group. The source does not store it. The URL is `group=<key>` and an optional `groupDir=desc`. An unknown key or any other direction is ignored. While a group is active, each `TableRow` carries `__group: { value: string | null; title: string }`. `value` is normalized on the server, so the client compares it with `===` and inserts a title row when it changes. `null` is titled "None". A boolean column maps `true`/`false`, `1`/`0`, and the strings `"true"`/`"false"`/`"1"`/`"0"` to `"true"` or `"false"`. The same group can continue onto the next page. Column keys starting with `__` are reserved, and `defineResource` throws for one. `TableSchema.groups` and `TableSchema.group` are present on an index table that declared groups (`group` is `null` when none is active). The echoed `group` is `{ key, dir }` only. Relation managers and embedded tables omit both, and their `list` calls do not receive `group`.

Visibility is not in the URL. `useColumnVisibility` (`client/column_visibility.ts`) reads `localStorage` key `dashkit:<panelPrefix>:<resourceSlug>:columns`, an explicit `{ [columnKey]: boolean }` map (`true` shows the column). A missing key is shown unless `hiddenByDefault` is true, so a column that gains the flag later stays hidden until the user shows it. Unknown keys and keys for columns that are not toggleable are dropped. Unparseable JSON, or JSON that is not a map of booleans, falls back to the defaults and does not throw. The hook uses `useSyncExternalStore`. Its server snapshot is those defaults, so hydration does not read storage. `<panelPrefix>` is `TableSchema.meta.prefix`, the mount prefix already passed to `buildTable` (`/admin`, or `/` when the panel is mounted at the root). Embedded tables carry the same prefix, so they share the index key even though their `urls.index` is a nested path.

`kind: 'custom'` is the only open member. `component` is a name the app registered. `props` is plain JSON, sent once on the column. A `.state()` callback replaces `row.values[key]` for that column after `source.list` and is not copied onto the column. The callback is synchronous. `.sortable()` on a `.state()` column requires the source key; the schema still echoes the column key.

A plain boolean cell is a check or an x. The words Yes and No are the accessible name, not visible text. `null` and `undefined` stay the empty dash. `.trueLabel()`, `.falseLabel()`, `.nullLabel()`, or `.colors()` opt into visible text, a distinct null state, and colors. `1` / `0` and the strings `"true"` / `"false"` / `"1"` / `"0"` still coerce. Anything else is shown as text.

`ColumnColor` is `'gray' | 'primary' | 'success' | 'warning' | 'danger' | 'info'` or a `#rgb` / `#rrggbb` hex — not Badge variant names. The client maps the names in `client/cells/colors.ts`. `gray` and any value without a mapping use the `secondary` badge variant, which is what badge columns rendered before color maps existed. `success`, `warning`, and `info` are semantic variants; their tokens live in `theme.css` for light and dark. A hex badge is painted inline, and its text is whichever of `#ffffff` and `#1c1917` has the higher WCAG contrast. A hex icon is that color as plain text, with no contrast fallback. `.badge()` and `.icon()` reject any other color string when the column is defined.

`IconName` is Lucide's own icon-name union (`lucide-react/dynamic`). `.icon()` checks each mapped name against Lucide's `iconNames` when the column is defined and throws if it is not a real icon. The cell loads that one icon on demand and reserves a `size-4` box until the chunk arrives. A value with no map entry renders as text. Boolean check and x stay direct named imports.

Image cell values are URLs by the time they reach the client. `resolveFileUrl(prefix, value)` is the one helper: temp tokens and empty values become `null`, `http(s)://` and `/`-absolute values pass through, and any other string is prefixed with `/files/` under the mount prefix. `buildForm` uses it for a file field's `valuePreviewUrl`. `buildTable` computes the image column keys once, then rewrites only those keys. Relation tables call `buildTable`, so they get the same rewrite.

Number and money formatting runs in the cell renderer (`shared/column_format.ts`), not in LucidSource or ApiSource. Numeric strings are coerced with `Number`; a non-numeric string is shown as-is. Booleans accept `true`/`false`, `1`/`0`, and `"true"`/`"false"`/`"1"`/`"0"`. `.number()` and `.money()` build the `Intl.NumberFormat` when the column is defined. An invalid currency, locale, or `decimals` throws there, naming the column and the bad option, instead of throwing while the table renders. The formatter is cached by locale plus options and reused for every cell. Omitted `format.locale` uses `DEFAULT_COLUMN_LOCALE` (`en-US`), not the browser language. `ColumnDef` stores a spec discriminated on `kind`, and `toTableColumn` copies it. Image `size` 40 and `rounded` false are applied only in `.image()`.

The client picks a renderer from `cellRenderers` in `client/cells/renderers.tsx` (`{ [K in ColumnKind]: CellRenderer<K> }`). The `custom` entry calls `resolveCell`. Filter controls switch on `FilterSpec['type']` the same way, with an exhaustive `never` default.

```ts
type FilterValue = string | string[] | boolean | Record<string, string | number | boolean | null>
type FilterSpec =
  | { type: 'select'; key: string; label: string; options: OptionSpec[]; multiple: boolean; default?: string | string[] }
  | { type: 'ternary'; key: string; label: string; trueLabel: string; falseLabel: string; placeholder: string; default?: boolean }
  | { type: 'relation'; key: string; label: string; multiple: boolean; searchable: boolean; preload: boolean;
      emptyOption?: { label: string }; optionsUrl: string;
      options?: RelationOption[];              // only with .preload(): first 20
      selectedLabels: Record<string, string>;  // keyed by the stringified id
      default?: string | string[] }
  | { type: 'checkbox'; key: string; label: string; toggle: boolean; default?: boolean }
  | { type: 'form'; key: string; label: string; fields: FieldNode[] }
  | { type: 'dateRange'; key: string; label: string; time: boolean; fields: FieldNode[] }
type FilterIndicator = { filter: string; label: string; removeField?: string; removable: boolean }
```

A single select still echoes a `string`. `.multiple()` echoes a `string[]`. A ternary echoes a `boolean`. A relation echoes a string or a `string[]`, and `_none` means the empty-relation choice. A checkbox echoes a `boolean`. A form filter, including `dateRange`, echoes a record of its fields. `''` in `TableSchema.filters` means the user cleared that key (so a default stays off) and is not sent to the source. `''` inside a form record clears that one field. `ListParams.filterQueries` carries `.query()` callbacks keyed by filter. LucidSource runs each callback inside its own `where` group. An object value with no callback and no `dateRanges` entry throws there, because `where(key, value)` cannot take an object. ApiSource ignores the callbacks and forwards the values: a record becomes `key[field]=value`. Relation-tab badges stay unfiltered counts; the active table is the only place filters apply.

A `dateRange` with no custom `.query()` is applied by the source, not by a default callback. `parseFilterInput` puts the instants on `ListParams.dateRanges`: `{ column, from?: { operator, at }, until?: { operator, at } }`. `at` is a Luxon `DateTime` computed by `dateRangeBounds` in the app timezone (`process.env.TZ`, or UTC when that is unset or not a real zone). Day mode is half-open (`>=` start of `from`, `<` start of the day after `until`). `{ time: true }` is `>=` and `<=` of the exact instants. `filters.ts` stays dialect-free and does not import Lucid. LucidSource reads `query.client.dialect.name`. `postgres` binds `at.toUTC().toISO()` and does not wrap the column, so the predicate stays sargable. sqlite, mysql, and any other dialect bind `yyyy-MM-dd HH:mm:ss` in the app zone. A Postgres `timestamp without time zone` column ignores the offset and compares as wall time; hosts should use `timestamptz` (Lucid `table.timestamp()` on Postgres). A custom `.query()` wins: that key is omitted from `dateRanges` and the callback receives the raw `{ from, until }` strings. There is no third `.query()` argument. ApiSource ignores `dateRanges` and forwards those raw strings (`createdAt[from]=2026-10-01&createdAt[until]=2026-10-15`). The upstream interprets them. The two sources do not send the same wire value: Lucid applies offset instants, and ApiSource forwards the filter text.

`TableSchema.filterIndicators` is the chip list. `buildFilterIndicators` produces it from the parsed filters after `resolveRelationFilters`, with no extra query. The client renders those labels and does not build chip text.

`meta.emptyState` is present only when `pagination.total === 0`. A page past the last row (`rows` empty, `total` above zero) is not an empty table, so the key is omitted. The object is already resolved — the client does not pick a variant or fill in copy:

```ts
meta.emptyState?: {
  variant: 'empty' | 'filtered'
  heading: string
  description?: string
  icon?: IconName
}
```

`variant: 'filtered'` means `search` is non-empty, or at least one chip has `removable: true`. A default that produces a removable chip counts. A `.removable(false)` chip does not, because the user cannot clear it. The `empty` heading is the resource's `emptyState.heading`, or `No ${label}` when that is unset. `label` is `resourceLabels(resource).plural`: the nav label, or `humanize(name)` when that is unset, lowercased. `blog_posts` reads `No blog posts` and a nav label `Stories` reads `No stories`. `singular` strips a trailing `s` from that plural and capitalizes the first letter (`Post`, or `Article` when the nav label is `Articles`). Created, saved, and deleted flashes use `singular`. Prebuilt delete uses both. `description` and `icon` are copied from the resource only for the `empty` variant. The `filtered` heading is `No ${label} match your filters`, or `No ${label} match your search` when search is the only thing that counts, with no configured description or icon. Relation tables call `buildTable` on the child, so they use the child's `emptyState`. There is no extra query.

`selectedLabels` is filled by `DataSource.optionLabels`, one lookup per relation filter, before `list()`. A returned `Map` means the source checked existence, and ids missing from it are removed from the echo. `null` means the source cannot resolve labels: the ids stay, and the client uses the label from the option that was picked, then the raw id. `.preload()` adds `options` from one capped `options()` call, run in the same `Promise.all` as the label lookup. The filter route slices that page to 20 even when the source does not.

`DataSource.supportsLookupCallbacks` is the capability flag for `.optionsQuery()` and `.optionLabel()`. LucidSource sets it. ApiSource leaves it unset. `DataSource.requiresFilterQuery` is the flag for the `where(key, value)` fallback. LucidSource sets it, so a `form()` or `checkbox()` filter with no `.query()` throws from `defineResource`. A `dateRange` with no `.query()` does not throw: LucidSource applies `dateRanges`. ApiSource leaves the flag unset and forwards the raw value. ScopedSource passes the inner source's value through, along with `hasRelation`, `relationKeyType`, `options`, `optionLabels`, `reservedFilterKeys`, and `requiresFilterQuery`. List params pass through to the inner source. A `dateRanges` entry on the owner foreign key is dropped, the same as a `.query()` on that key, so the owner id stays a plain filter. `defineResource` reads the flags. It does not check the source's class.

```jsonc
{
  "resource": "posts",
  "columns": [
    { "key": "title", "label": "Title", "sortable": true, "kind": "text" },
    { "key": "status", "label": "Status", "sortable": false, "kind": "badge",
      "format": { "colors": { "draft": "gray", "published": "success" } } },
    { "key": "featured", "label": "Featured", "sortable": false, "kind": "boolean" },
    { "key": "price", "label": "Price", "sortable": false, "kind": "money",
      "format": { "currency": "USD" } },
    { "key": "stock", "label": "Stock", "sortable": false, "kind": "number",
      "format": { "decimals": 0 } },
    { "key": "visibility", "label": "Visibility", "sortable": false, "kind": "icon",
      "format": { "map": { "public": "globe", "private": "lock" },
                 "colors": { "public": "success" } } },
    { "key": "coverImage", "label": "Cover", "sortable": false, "kind": "image",
      "format": { "size": 40, "rounded": true } }
  ],
  "rows": [{
    "id": 7,
    "values": {
      "title": "Hello",
      "status": "draft",
      "featured": true,
      "price": "1234.50",          // raw — the client formats money and numbers
      "coverImage": "/admin/files/posts/cover.png"  // image keys already resolved
    },
    "abilities": { "view": true, "update": true, "delete": true },
    "actions": ["delete"],                // row actions allowed for THIS record
    // omitted when empty. Record actions only — header and bulk stay hidden.
    "disabledActions": { "archive": "Only drafts can be archived" }
  }],
  "pagination": {
    "page": 1, "perPage": 25, "total": 42, "lastPage": 2,
    "options": [10, 25, 50, 100],   // omitted when perPageOptions is undeclared
    "defaultPerPage": 25             // present whenever defaultPerPage is declared
  },
  "sort": { "key": "title", "dir": "asc" },   // echo of the APPLIED state
  "search": null,
  "filters": { "status": ["draft", "published"], "featured": true, "visibility": "public",
               "publishedAt": { "from": "2026-10-01", "until": "2026-10-15" } },
  "filterIndicators": [
    { "filter": "status", "label": "Status: Draft, Published", "removable": true },
    { "filter": "publishedAt", "label": "Published from Oct 1, 2026", "removeField": "from", "removable": true }
  ],
  "meta": {
    "idKey": "id",
    "urls": { "index": "/admin/posts", "create": "/admin/posts/create" },
    "abilities": { "create": true, "update": true, "delete": true },
    // update/delete here mean "may be allowed for some rows", not every row.
    // readOnly tables still compute view via can('view', row);
    // update and delete are forced false and actions is [].
    "actions": [ /* row ActionSpecs. form: 'lazy' and formUrl when the action has a form */ ],
    "bulkActions": [ /* .bulk() ActionSpecs */ ],
    "filters": [ /* FilterSpec[] — select, ternary, relation, checkbox, form, dateRange */ ]
  }
}
```

`pagination.options` is present only when the resource declared `perPageOptions`. `pagination.defaultPerPage` is present whenever the resource declared `defaultPerPage`, including with no options. `perPage` is the size `buildTable` applied. A resource that declares neither field omits both extra keys.

`disabledActions` is omitted when empty. It is a record-action map of action name → policy message. Header actions (`record` null) and bulk actions are never in it.

`CanFn` returns a boolean. `AccessFn` returns `Promise<AccessResult>` (`{ allowed, message? }`) from the same per-request memo. An empty `message` is dropped. `resolveActionAccess` is the one rule for the table, the record page, and `handleAction`, in this order: `.visible()` false or `.hidden()` true → `hidden` (the policy is not asked); the ability allowed → `allowed`; a record action denied with a message that called `.authorizationTooltip()` → `disabled`; every other denial → `hidden`. A direct call that is not `allowed` is `403` `{ message }`, and the policy text replaces `Not authorized to …` when the denial had one.

### NavSchema

```jsonc
{ "brand": "Dashkit Demo",
  "items": [{ "label": "Comments", "url": "/admin/comments", "group": "Content", "badge": 3 }] }
```

Attached to every full page render. Resources that fail `viewAny`, and pages that fail `access`, are left out. Items from both kinds share one list, sorted by `nav.sort` and then `registrationIndex`.

When a dashboard is registered, `buildNav` pins a Dashboard item first, with `exact: true` and the panel prefix as `url`. It is not part of that sort. The client highlights `exact` only when the path equals `url`, so `/admin` does not stay active on `/admin/posts`. No Dashboard item is built when no dashboard is registered.

### PageSchema

A custom page is app React. Dashkit renders the app's Inertia component with `{ page, nav, ...loaderProps }`. `PageSchema` is plain JSON:

```ts
interface PageSchema {
  slug: string
  url: string
  title: string
  heading: string
  subheading?: string
}
```

`GET :prefix/:slug` is the existing index route. `handleIndex` resolves `registry.page(slug)` before the resource lookup. No new route is registered. A path under that slug (`/create`, `/:id`) still goes through the resource handlers. The shared lookup checks `registry.has()` and throws Adonis's not-found exception, so a page slug and an unknown resource name are both a 404 with the same body. See [Custom pages](pages.md).

### DashboardSchema

`GET :prefix` renders `dashkit/dashboard` when `dashkit.dashboard()` was called. The prop is `dashboard`. Widgets are a closed union on `kind`. `stat` is the only member. The error is a `state`, not a second kind.

```ts
type WidgetKind = 'stat'
type WidgetState =
  | { status: 'ok'; value: number | string }
  | { status: 'error' }
interface StatWidget {
  kind: 'stat'
  key: string
  label: string
  description?: string
  url?: string
  state: WidgetState
}
interface DashboardSchema {
  widgets: StatWidget[]
  empty?: string // "Nothing is available yet." when the user can see no nav entries
}
```

`value` is a finite number or a string. A numeric string is how a Postgres count arrives (`$extras.total`). The client formats numbers with `formatNumberValue` and `DEFAULT_COLUMN_LOCALE`. An unsafe `url` is rejected when `.url()` is called, and the client will not put any other scheme on an `href`. `{ status: 'error' }` carries no message. See [Dashboards](dashboard.md).

## HTTP endpoints

All mounted by `router.dashkit({ prefix, brand, middleware })` — one macro, resource-agnostic handlers resolving via `registry.get(params.resource)`. `GET :prefix/:resource` checks a page first:

```
GET    :prefix                           dashboard, else first visible nav item, else an empty dashboard
GET    :prefix/:resource                 index    (ability: viewAny)
GET    :prefix/:resource/create          create form      (create)
POST   :prefix/:resource                 store            (create)
GET    :prefix/:resource/:id             show / infolist  (view, per-record)  ← embeds relation managers, read-only
GET    :prefix/:resource/:id/edit        edit form        (update, per-record)  ← also serves reactive reloads; embeds relation managers
PUT    :prefix/:resource/:id             update           (update, per-record)
DELETE :prefix/:resource/:id             destroy          (delete, per-record)
GET    :prefix/:resource/:id/relations/:name/attach-options        unattached options (parent view + attach)
                                              whereNotIn pivot subquery. JSON [{value,label}]
GET    :prefix/:resource/:id/relations/:name/actions/:action/form  attach modal (attach)
POST   :prefix/:resource/:id/relations/:name/actions/:action       attach/detach (parent attach/detach)
                                              Same flash + redirect contract as resource actions.
                                              Authorize, then Vine. Unknown ids and ids outside
                                              attachQuery() are 422. Already-attached ids are skipped.
                                              Bulk detach loads rows with one whereIn.
GET    :prefix/:resource/:id/relations/:name/create                 nested create form (HasMany)
POST   :prefix/:resource/:id/relations/:name                       nested store (forces foreign key)
GET    :prefix/:resource/:id/relations/:name/:childId              nested show
GET    :prefix/:resource/:id/relations/:name/:childId/edit         nested edit
PUT    :prefix/:resource/:id/relations/:name/:childId              nested update
DELETE :prefix/:resource/:id/relations/:name/:childId              nested delete
GET    :prefix/:resource/rel/:field      relation options (viewAny)   → JSON [{value,label}]
GET    :prefix/:resource/filter-rel/:key   relation-filter options (viewAny) → JSON [{value,label}]
POST   :prefix/:resource/actions/:name   run action       (action name / .ability())
                                              Inertia: flash a toast and redirect.
                                              actions.delete() from a record page → index. Otherwise back().
                                              Denied, unknown record, empty bulk, and cancel flash error and redirect back.
                                              Vine errors flash to the session (error bag action.<name>).
                                              Unknown action name stays 404. Authorize, then validate.
                                              A table visit reloads only errors and flash, then the table refreshes itself.
                                              A record page visit reloads the page (preserveState only while there are errors).
GET    :prefix/:resource/actions/:name/form  lazy modal form  (same gate)  → { form: SchemaNode[] }
                                              query: recordId. 400 when the action has no form or is bulk
POST   :prefix/uploads                   multipart upload → token JSON
GET    :prefix/uploads/:token/preview    temp-file preview
GET    :prefix/files/*                   promoted files (traversal-guarded)
```

Relation tabs are keyed by `def.name` (`resource` for HasMany, the Lucid relation name for BelongsToMany). Each tab badge is one `DataSource.count()` (Lucid: `count('* as total')` with the same filters; many-to-many: one query on the pivot table). A source without `count()` falls back to `list`. There is no `meta.count`.

BelongsToMany actions are not the related resource's actions. Attach is a header action. Detach and bulk detach are the only row and bulk actions. View and Edit links go to the related resource's own pages. The view page shows the table and hides the actions.

Static segments (`/uploads`, `/files`, `/create`, `/rel`, `/filter-rel`, `/actions`, and under a relation `attach-options` / `actions` / `create`) are registered before `/:resource`/`/:id` params — ordering matters if you add routes. `GET /:resource/actions/:name/form` is registered beside `POST /:resource/actions/:name`, and both sit before `/:resource/:id`. A record whose id is `actions` would otherwise swallow the action routes; no fixture in this repo uses a string id, so that case is not exercised here. `filter-rel` is a separate route from `rel` because a form field and a filter can share a key and still use different `optionsQuery` / `optionLabel` settings. The filter route reads the resource's `FilterDef`. Embedded tables call it on the child resource.

`ActionSpec.form` is `SchemaNode[]` on a record page and `'lazy'` on a table row. `formUrl` is set only for `'lazy'`. The client GETs that URL with `?recordId=` and does not assemble dashkit paths itself. `buildActionForm` is the one builder for both the record page and the form endpoint, so `fill()`, hints, and relation `valueLabel`s match. The table build does not call it.

## Server pieces (`packages/dashkit/src`)

| Module | Role |
|---|---|
| `define_resource.ts` | config → normalized `ResourceDefinition` (transformer + validator normalized once). `kind: 'resource'` |
| `define_page.ts` | `definePage` → `PageDefinition` (`kind: 'page'`). `url()` reads the registry prefix when called |
| `widgets.ts` | `stat()` → `StatWidgetDef` (`kind: 'stat'`). URL check, key, visible, timeout |
| `registry.ts` | resources and pages in separate maps; one dashboard; one registration counter; holds `prefix`/`brand` |
| `providers/dashkit_provider.ts` | container bindings (`dashkit.registry`, `dashkit.uploads`) + the `router.dashkit` macro |
| `schema/builder.ts` | `buildForm`, `buildActionForm`, ActionSpec building (visibleWhen, hints, valueLabel, abilities, action filtering) |
| `schema/action_access.ts` | `resolveActionAccess` (hidden, then allowed, then disabled) and the per-request `(ability, recordKey)` memo of `AccessResult` |
| `filters.ts` | `filter.select` / `filter.ternary` / `filter.relation` / `filter.checkbox` / `filter.form` / `filter.dateRange`, `parseFilterInput` (one parser for index and relation tables), `resolveRelationFilters` (one batched label lookup per relation filter, before `list()`), `buildFilterIndicators` |
| `groups.ts` | `group()` and `GroupDef`. Boot checks for reserved `__` column keys, unknown group columns, and preloads |
| `schema/table_builder.ts` | `buildTable` (sort/filter validation, source.list, per-row abilities and actions, `meta.emptyState` when `total === 0`, `meta.prefix`, `toggleable` copied from the column, `__group` on grouped rows) |
| `shared/column_visibility.ts` | visibility map: defaults, corrupt JSON, unknown and non-toggleable keys |
| `schema/empty_state.ts` | `resolveEmptyState` — variant, heading, description, and icon from `total`, search, and removable chips. The heading's plural comes from `resourceLabels` |
| `schema/resource_labels.ts` | `resourceLabels(resource)` → `{ singular, plural }`. One helper for empty states, flashes, and prebuilt delete copy |
| `prebuilt_actions.ts` | `actions.delete()` and `actions.bulkDelete()`. Ordinary `ActionDef`s; the handler calls `source.delete(id)` |
| `schema/relation_builder.ts` | `buildRelations` — owner page tabs + a scoped child `TableSchema`. Badges call `count()` |
| `data_source/scoped_source.ts` | forces a foreign key on list/create/update/delete/count; passes `options` and `optionLabels` through |
| `data_source/pivot_scoped_source.ts` | many-to-many list/find/count via the owner capability. create/update/delete throw |
| `schema/nav_builder.ts` | `buildNav` from a merged `NavEntry[]` (labels, groups, sort, badges). Pins Dashboard first when `dashboardUrl` is set |
| `schema/dashboard_builder.ts` | `resolveDashboard` — visible checks first, then `Promise.allSettled` with a per-widget timeout |
| `schema/hints.ts` | Vine `toJSONSchema()` → advisory field hints (incl. array items for repeaters) |
| `controllers/handlers.ts` | the seven CRUD handlers + rel/action/action-form/upload handlers. `handleIndex` delegates to a page when the slug matches one |
| `controllers/page_handlers.ts` | `handlePage` — authorize `access`, then the loader, then Inertia |
| `controllers/dashboard_handlers.ts` | `handleDashboard` — `dashkit/dashboard`, redirect to the first visible nav item, or an empty dashboard when the user can see none |
| `controllers/handler_context.ts` | shared authorization gate, nav, flash, file promotion. `pageAccessFor` shares the per-request memo |
| `controllers/relation_handlers.ts` | HasMany managers: open the owner, render or save the child |
| `data_source/` | the contract + `LucidSource` + `ApiSource` |
| `uploads/upload_service.ts` | token/temp/promote/TTL machinery (fs + sidecar JSON, no DB) |
| `authorization.ts` | `AuthorizeHook`, `AccessResult`, `CanFn`, `AccessFn`, `bouncerPolicy`, ability types |
| `commands/` | `make:dashkit:resource`, `make:dashkit:page`, `make:dashkit:widget`, `make:dashkit:relation-manager`, `make:dashkit:field`, `make:dashkit:column`, `make:dashkit:entry`, `make:dashkit:theme` |

## Client pieces (`packages/dashkit/src/client`) — prebuilt with `tsc` into `dist/client`

| Module | Role |
|---|---|
| `resolver.tsx` | `FIELD_REGISTRY` (inputs), `DISPLAY_REGISTRY` (view entries), `LAYOUT_REGISTRY` (section, tabs, tab, grid, fieldset), `NodeResolver` (passes `errors` and `display` into every layout) |
| `collect_values.ts` | `collectValues` — every layout, including inactive tabs |
| `pages/form.tsx` / `pages/index.tsx` | the two generic Inertia pages (form + infolist branch; table + filters + selection) |
| `panel_page.tsx` | `PanelPage` — `AdminShell`, `<Head title>`, heading, subheading. The app supplies the body |
| `pages.ts` | `dashkitPages` map for the consumer's Inertia resolver (local page with same name overrides) |
| `pages/dashboard.tsx` | the generic dashboard. Looks up `widgetRenderers` and does not branch on app code |
| `widgets/renderers.tsx` | `widgetRenderers: { [K in WidgetKind]: WidgetRenderer<K> }` with an exhaustive `never` default |
| `fields/` `entries/` | one input component and one display entry per field type |
| `actions/` | ActionBar + ActionButton (confirm dialog / form modal / plain; `useHttp` submit; body includes `context: 'record' \| 'table'`; ActionResult interpretation). A table passes its own refresh so an embedded relation table reloads only itself |
| `admin_shell.tsx` | sidebar chrome from NavSchema. The shell root (`data-slot="shell"`, `data-dashkit`) renders with or without nav |
| `column_visibility.ts` | `useColumnVisibility` — the one reader of the per-resource column map |
| `column_picker.tsx` | toolbar menu of `.toggleable()` columns |
| `ui/` | vendored shadcn primitives (dashkit-owned; consumers never run shadcn) |
| `theme.css` | shadcn design tokens in `@layer base` — the consumer's theming surface. See [Theming](theming.md) |

TypeScript 7 `tsc` emits `dist/client` (JavaScript and `.d.ts`) and the build copies `theme.css` to `dist/theme.css`. Tailwind scans `node_modules/@tzelonpulse/dashkit/dist/client` via `@source`. There is no CSS build and no bundler. Vite still dedupes React.

### Client state

Fetch from event handlers, not from effects. A popover opens or an input changes, and that handler starts the request. Derive state instead of copying it: a selection belongs to the row ids it was made from, and a different page reads as an empty selection. An effect is only for syncing with something outside React. The relation-options hook's one effect aborts the in-flight request and clears its debounce timer when the component unmounts. Column visibility is the other external store: `useColumnVisibility` reads `localStorage` through `useSyncExternalStore`, and its server snapshot is the column defaults.

Oxlint enforces that rule. `useEffect` and `useLayoutEffect` are banned, including `React.useEffect` and `React.useLayoutEffect` reached through a namespace or default import. The one allowlisted file is `packages/dashkit/src/client/relation_search.ts`. A new effect is a config change a reviewer can see. See [Lint and codebase health](lint.md).

## Styling hooks

`data-slot` names on the shell, and the `data-dashkit` marker, are public API. Renaming one is a breaking change.

| Hook | Element | What it is |
|---|---|---|
| `data-dashkit` | Shell root, and every portaled content root | Scope for the base border and outline rules. Portals mount on `document.body`, so each content root carries the marker itself |
| `data-slot="shell"` | Shell root | The panel, with or without a sidebar |
| `data-slot="sidebar"` | `aside` | The sidebar. Present only when nav is passed |
| `data-slot="brand"` | Brand line | `nav.brand` |
| `data-slot="nav"` | `nav` | The link list |
| `data-slot="header"` | `div` from `PageHeader` | The page title region inside `content`. A `div`, not a `header` element |
| `data-slot="content"` | The region beside the sidebar | Page body |

```css
[data-slot='sidebar'] { border-right-width: 2px; }
```

Base rules are not a global `*`. They sit in `@layer base` on `:where([data-dashkit], [data-dashkit] *, [data-dashkit] ::before, [data-dashkit] ::after)`, so a host page outside that marker keeps its own borders. Shell background, text, and font are classes on the shell root (`bg-background text-foreground font-sans`), not base rules.

## Layers

The package is one dependency graph, checked by `fallow architecture --boundaries`. First match wins, and `requireAllFiles` is on, so every source file is in exactly one zone. A zone may import itself. The type-only exceptions are `client` → `contracts` and `testing` → `contracts`.

```mermaid
flowchart BT
  shared
  contracts
  client_ui
  commands
  api_example
  source_core --> contracts
  dsl --> contracts
  dsl --> shared
  adapters --> contracts
  adapters --> source_core
  compile --> dsl
  compile --> contracts
  compile --> source_core
  compile --> shared
  http --> compile
  http --> dsl
  http --> contracts
  http --> source_core
  http --> shared
  commands --> shared
  client --> client_ui
  client --> shared
  client -.->|type only| contracts
  testing -.->|type only| contracts
  public_api --> http
  public_api --> adapters
  public_api --> dsl
  public_api --> client
  admin_example --> public_api
  admin_example --> testing
```

`api_example` imports nothing outside itself. `commands` imports `shared` for the theme token list (`make:dashkit:theme`). The diagram shows that arrow.

| Zone | Files | May import |
|---|---|---|
| `public_api` | `index.ts`, `client/index.ts`, `providers/dashkit_provider.ts`, `services/main.ts`, `commands/main.ts` | Any zone. This is the only place that re-exports `LucidSource` and `ApiSource` |
| `shared` | `shared/**` | Nothing else |
| `client_ui` | `client/ui/**`, `client/lib/**` | Nothing else |
| `client` | The rest of `client/**` | `client_ui`, `shared`, and type-only `contracts` |
| `contracts` | `schema/types.ts`, `schema/*_types.ts`, `schema/hints.ts`, `data_source/types.ts` | `shared` (column format types; `table_types` re-exports them) |
| `source_core` | `data_source/scoped_source.ts`, `data_source/pivot_scoped_source.ts` | `contracts` |
| `adapters` | The rest of `data_source/**` | `contracts`, `source_core` |
| `compile` | The rest of `schema/**` | `dsl`, `contracts`, `source_core`, `shared` |
| `http` | Controllers, providers, services, uploads, `registry.ts` | `compile`, `dsl`, `contracts`, `source_core`, `shared`. Not `adapters` |
| `commands` | `commands/**` | `shared` (the theme token list only) |
| `dsl` | Top-level `src/*.ts` | `contracts`, `shared` |
| `testing` | `src/testing/**` | Type-only `contracts`. The `@tzelonpulse/dashkit/testing` export. Not imported by `client` |
| `admin_example` | `apps/admin-example/**` | The public entry, including `@tzelonpulse/dashkit/testing` and `@tzelonpulse/dashkit/client/ui`. See the fallow note below |
| `api_example` | `apps/api-example/**` | Nothing else. No cross-app imports |

`dsl`, `compile`, and `http` do not import `LucidSource` or `ApiSource`. `@adonisjs/lucid` is imported only from `data_source/lucid_source.ts`. Filter callbacks do not mention it.

`DataSource` takes the row type and a query type. `QueryOf<S>` reads the query type back out. `LucidQuery<M>` is `ModelQueryBuilderContract<M>`, exported next to `LucidSource`. `ApiFilterQuery` is the plain filter-params object ApiSource forwards. `defineResource` passes `FilterBuilder<QueryOf<S>>` into `filters`. Write `filters: (filter) => [...]` so the parameter shadows the import and `.query()` is typed with no annotation. The global `filter` export keeps `Q` at `unknown` for a filter declared outside the resource; pass `LucidQuery<typeof Model>` there. `.optionsQuery()` is the related model's query, not `QueryOf`, so it takes its own argument (`LucidQuery<typeof User>` for an author filter). A `.query()` type argument that is not the source's query is a type error. Never pass a type argument to `defineResource`. The row type comes from the source.

fallow follows a named import through `index.ts` to the file that defines the name. `allow = ["public_api"]` would reject `import { filter } from '@tzelonpulse/dashkit'`, because `filter` is defined in `dsl`. `admin_example` therefore allows the zones those public names come from: `public_api`, `adapters`, `dsl`, `contracts`, `client`, `client_ui`, `compile`, `shared`, `source_core`, `http`, `commands`, and `testing`. `@tzelonpulse/dashkit/client/ui` re-exports the shadcn primitives, and fallow attributes that import to the file that defines the component, so `client_ui` is on the list. `client` does not allow `testing`, so the test helpers cannot be reached from `@tzelonpulse/dashkit/client`. A `@tzelonpulse/dashkit/src/*` import or a relative path into `packages/` is banned by oxlint, which is what catches a deep import fallow cannot tell apart from the public barrel. `api_example` allows nothing outside itself.

`fallow audit` fails a pull request only on findings that pull request introduces.

## Extension points

- **Custom field, column, or entry**: augment the `@tzelonpulse/dashkit/types` export (`declare module '@tzelonpulse/dashkit/types'`), register the component with `registerDashkit` before `createInertiaApp`, and reference it with `field.custom` / `column().custom` / `entry.custom`. Built-in unions stay closed (`type: 'custom'`, `kind: 'custom'`). See [Custom components](custom-components.md).
- **New built-in field type**: add the node interface + `FieldType` member + `field.x()` factory (server; the generic builder handles value/options/hints/visibility automatically) → input component in `FIELD_REGISTRY` → entry in `DISPLAY_REGISTRY`.
- **New built-in column kind**: extend `ColumnKind`, the `TableColumn` union, and `cellRenderers` in `client/cells/renderers.tsx`. `ResourceTable` only looks the renderer up.
- **New built-in widget kind**: extend `WidgetKind`, the `WidgetSchema` union, and `widgetRenderers` in `client/widgets/renderers.tsx`. The dashboard page only looks the renderer up. A missing entry fails typecheck.
- **Relation manager**: `relations: () => [relation.hasMany('comments', 'postId')]` on the owner, or `relation.belongsToMany('tags', { resource, recordTitle, pivot? })`. The child must already be a registered resource. BelongsToMany needs `source.manyToMany()`.
- **New data source**: implement `DataSource` — nothing else changes.
- **Custom pages**: `definePage` plus an app Inertia component. Dashkit owns the route, the nav entry, authorization, and `PanelPage`. See [Custom pages](pages.md).
- **Page override**: create `inertia/pages/dashkit/form.tsx` (or `index.tsx`) in the consumer app — local pages win in the resolver.

## Executable specification

The test suites are the most precise behavior docs: `packages/dashkit/tests/` (schema builders, sources, uploads — pure unit), `apps/admin-example/tests/functional/dashkit/` (every endpoint contract over HTTP), `apps/admin-example/tests/browser/` (real-browser journeys per feature).
