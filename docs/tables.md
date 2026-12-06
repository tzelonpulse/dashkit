# Tables

The resource's `table: () => ColumnDef[]` declares the index page. The server compiles it — with the current page/sort/search/filters from the query string — into a `TableSchema`; the generic index page renders it. Everything is **server-driven and URL-addressable**: the URL is shareable state.

## Columns

```ts
import { column } from '@tzelonpulse/dashkit'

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
| `.boolean()` | check / x, label only in the accessible name. `null` is the empty dash. `.trueLabel()` `.falseLabel()` `.nullLabel()` `.colors()` opt into visible text, a null state, and colors |
| `.custom('score-icon', props?)` | registered cell. Props are plain JSON, once per column |
| `.state(fn)` | cell value from the raw row. Sync plain JSON. `.sortable('sourceKey')` or it is not sortable |
| `.number({ decimals?, locale? })` | `Intl.NumberFormat` |
| `.money(currency, { locale? })` | `Intl.NumberFormat` currency style |
| `.icon({ map, colors? })` | value → any Lucide icon, loaded on demand |
| `.image({ size?, rounded? })` | thumbnail; stored keys become file URLs |
| `.dateTime()` | cell renders as a localized date-time |
| `.toggleable({ hiddenByDefault? })` | the user can hide the column. Omitted `hiddenByDefault` starts visible |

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

## Column visibility

```ts
column('price').money('USD').toggleable(),
column('internalRef').label('Internal ref').toggleable({ hiddenByDefault: true }),
```

`.toggleable()` puts `toggleable: { hiddenByDefault: boolean }` on that column in `TableSchema`. Omitting `hiddenByDefault` stores `false`, so the column starts visible. The server still sends every column and every cell. Nothing is added to the query string and there is no new route.

The toolbar shows a Columns menu when at least one column is toggleable. The menu lists those columns only. A column without `.toggleable()` is always shown and is not in the menu. The row-actions header and the bulk checkbox are not columns, so they are not in the menu either.

The choice lives in `localStorage` under `dashkit:<panelPrefix>:<resourceSlug>:columns`. `<panelPrefix>` is `TableSchema.meta.prefix` (the mount prefix, `/admin` in the example app) and `<resourceSlug>` is the resource name, so an embedded relation table shares the index page's choices. The value is an explicit `{ [columnKey]: boolean }` map. `true` shows the column and `false` hides it. A key that is missing uses the column's current default, so a column that later gets `hiddenByDefault` stays hidden until the user shows it. Keys for unknown columns, and keys for columns that are no longer toggleable, are ignored. If the stored value is not JSON or is not a map of booleans, the table uses the defaults and does not throw.

`useColumnVisibility` is the only reader. It uses `useSyncExternalStore`. The server snapshot is the defaults, so a hydrated render does not read storage and then disagree with the HTML.

## Column summaries

```ts
column('title').sortable().summarize([count().label('Posts')]),
column('price').money('USD').summarize([sum(), avg()]),
column('stock').number({ decimals: 0 }).summarize([sum()]),
```

`.summarize()` takes `sum()`, `avg()`, and `count()`. Each one accepts `.label()`. The labels are `Sum`, `Average`, and `Count` when you omit `.label()`.

`defineResource` throws in three cases. `sum()` or `avg()` on a column that is not `.number()` or `.money()`. Two summarizers of the same kind on one column. `.summarize()` on a `.state()` column, because that value is not a source column.

LucidSource runs one aggregate query for the whole set, with the same search, filters, and owner scope as the list. It is not limited to the current page. `count()` is `COUNT(column)`, so nulls in that column are skipped. It is not a count of every row. Postgres returns `sum` and `avg` as strings, and the source converts every result with `Number`. Integers above 2^53 are not exact after that conversion. An empty set is `null` for sum and average, and `0` for count. The client formats sum and average with that column's formatter, so a money column keeps its currency, and formats count as a plain integer. `null` is an em dash.

`TableSchema.summaries` is left off when the source has no `aggregate`. ApiSource does not implement it yet, so those columns show no summary row and raise no error.

Per-page summaries and per-group summaries are out of scope. Filament also offers a page total and a range ([summaries](https://filamentphp.com/docs/5.x/tables/summaries)). This slice is the filtered total only. A grouped table keeps that same filtered total. It does not split the summary by group.

## Grouping

```ts
groups: () => [
  group('status').label('Status'),
  group('authorId')
    .label('Author')
    .preload('author')
    .titleFrom((post) => post.author.fullName),
],
```

`groups` is for the resource index only. Relation managers and embedded tables leave `groups` off the schema, and they do not send `group` to the source.

The toolbar select sets `?group=<key>`. `groupDir=desc` reverses the non-null groups. Anything else, including a missing `groupDir`, is ascending. An unknown key is ignored. The page does not error.

Lucid orders by the group column, nulls last in both directions, then the column the user clicked, then the primary key. The primary key is added only while a group is active, so a page break inside one group cannot skip a row or show it twice. Put an index on the group column. `count` and `aggregate` ignore the group, so summaries stay the filtered total.

`titleFrom` is synchronous. It runs on the server over the row already loaded for this page, and it does not run a query. A foreign key titled from the related row has to `.preload(relation)`, and that relation must exist on the model. The relation name is sent on that list request as `ListParams.group.preload`. The source does not remember it. A null value is titled "None" and does not call `titleFrom`. A `.boolean()` column groups `true`, `false`, `1`, `0`, and the strings `"true"`, `"false"`, `"1"`, and `"0"` as `"true"` or `"false"`.

Each row carries `__group: { value, title }`. `value` is a string or null, so the client inserts a title row when `value` changes (`===`). The group column does not have to be visible. The same group continues onto the next page. Column keys starting with `__` are reserved.

Collapsible groups are out of scope. Per-group summaries are out of scope.

ApiSource sends the group key as its one `sort` / `dir` and drops the user's sort. Headers are not sortable while that group is active. Null order is up to the upstream API.

## Sort, search, pagination

- Header click toggles `?sort=title&dir=asc|desc`. Only keys declared `.sortable()` are accepted (query params are user input). On a Lucid index, that sort orders rows inside the active group. On ApiSource, a group replaces it and the headers are plain text until the group is cleared.
- The search box (debounced, 300ms) sets `?q=…` → `source.list({ search })`. Which columns search covers is **source** config (e.g. `LucidSource`'s `searchable: ['title', 'body']`).
- `?page=` and `?perPage=` paginate. `total` always comes from the source across the whole dataset — real pagination even for API-backed resources.

### Page size

`perPageOptions` and `defaultPerPage` sit on the resource, next to `emptyState`. They are not inside `table`, which stays a column list.

```ts
defineResource({
  perPageOptions: [10, 25, 50, 100],
  defaultPerPage: 25,
})
```

`defineResource` throws, and the message names the resource, when `perPageOptions` is empty, a value is not an integer from 1 to 100, the list is not strictly ascending (a duplicate fails that check), or `defaultPerPage` is not in the list. A `defaultPerPage` with no options is allowed when it is an integer from 1 to 100. It is echoed as `pagination.defaultPerPage` and used as the fallback. When options are set and `defaultPerPage` is omitted, the default is the first option.

There is no "all" choice. The cap stays 100.

`buildTable` is the only reader of the raw value. `BuildTableOptions.perPage` and `RelationQuery.perPage` stay numbers. Handlers pass the query string as `rawPerPage`, and that key wins when it is present. A direct caller passes `perPage: 10`. A string must be digits (`/^\d+$/`). Leading zeros are accepted (`010` is 10). A space (` 10`) is rejected. An integer number is also accepted. Arrays, `''`, `-5`, `2.5`, and `1e3` are invalid.

When options are declared, a value that is not in the list falls back to the default. It is not snapped to a nearby option. When no options are declared, a valid integer is clamped with `Math.min(100, n)`. `0` and any invalid value fall back to `defaultPerPage` if one was set, otherwise 15. Negatives and floats used to reach the data source. They now fall back.

`pagination.options` is sent only when options are declared. `pagination.defaultPerPage` is sent whenever the resource declares one, including with no options. `pagination.perPage` is the size that was applied. A resource that declares neither field omits both extra keys, so its payload stays the same.

The footer shows a "Per page" select, with accessible name "Rows per page", when `options` has at least two entries, the table is not in its empty state, and `total` is greater than the smallest option. Filament shows that select by default. Dashkit is opt-in, so a resource that sets nothing keeps today's table and the default of 15. Picking a size goes to page 1 through the same Inertia visit as sort and search (`preserveState: true`, `preserveScroll: true`, and `only: ['table']`). When the size equals the default, `perPage` is left off the URL. Sort, search, filter, and paging keep a non-default size in the query string. The URL is the only storage.

Relation tables use the child resource's own `perPageOptions` and `defaultPerPage`, not a setting on the relation definition. A per-relation override is a later follow-up. Their query keys are `rel[page]` and `rel[perPage]`, which do not collide with the owner page's `page` and `perPage`. A size that was valid on one tab and is missing from the next child's options falls back to that child's default.

Changing the size does not keep the first visible row, and it does not change column summaries. Those cover the filtered query, not the page. Select all still selects the current page.

Search, filters, sort, grouping, and pagination on the index are one `router.get` of the index URL. Inertia 3 (`@inertiajs/react` 3.6) remounts the page on a GET unless `preserveState` is set, and that remount is what drops the search caret. The visit sets `preserveState: true`, `preserveScroll: true`, and `only: ['table']`. The partial reload refreshes the table and leaves `nav` as it was. Each query is its own history entry, so back, forward, and reload read the URL. The debounce stays 300ms. Embedded relation tables call `router.reload`, which sets `preserveState` and `preserveScroll` itself, and reload only the `relations` prop. Clear filters drops `q` and clears the input in the same click, because the preserved component would otherwise keep the old text. Reset filters still leaves `q`.

## Filters

Filters are declared inline on the resource. Filament 5 has no `make:filament-filter` command (filters live in the table definition; the v5 file-generation list has no filter class generator), so dashkit has no `make:dashkit:filter` command either.

```ts
import { LucidQuery } from '@tzelonpulse/dashkit'

// Never write defineResource<Post>. The row type comes from the source.
// The parameter shadows the `filter` import. Its `.query()` callback is the
// resource source's query, so a Lucid resource needs no annotation.
// `.optionsQuery()` runs on the related model, so that one is annotated.
filters: (filter) => [
  filter.select('status').options(statusOptions).multiple(),
  filter.ternary('featured', { trueLabel: 'Featured', falseLabel: 'Not featured' }),
  filter
    .select('tag')
    .options(tagOptions)
    .query((query, value) => {
      query.whereLike('tags', `%${value}%`)
    }),
  filter.select('visibility').options(visibilityOptions).default('public'),
  filter
    .relation('authorId')
    .label('Author')
    .searchable()
    .preload()
    .multiple()
    .emptyOption('No author')
    .optionLabel((user) => `${user.fullName} (${user.email})`)
    .optionsQuery<LucidQuery<typeof User>>((query) => query.where('email', 'like', '%@excluded.test')),
]
```

| Chainable | Effect |
|---|---|
| `.label('…')` | control label (default: humanized key) |
| `.options([...])` | static options for a select. Unknown values are dropped |
| `.multiple()` | select and relation. Value becomes `string[]` (`whereIn`, capped at 50) |
| `.query((query, value) => …)` | Callback instead of the default `where` / `whereIn`. Inside `defineResource`, `query` is the source's query type. Outside, it is `unknown` until you pass `LucidQuery<typeof Model>`. The value is still the filter's value |
| `.default(value)` | used when the URL has no `filter[key]`. Must match the filter's value type and options |

## Relationship filters

`filter.relation(key)` filters by a related record. The key is the same one the source's `relations` config uses for `field.relation(key)`. There is still no per-resource React: the dropdown, the chips, and the route are generic.

```ts
source: new LucidSource(Post, {
  relations: {
    authorId: { model: () => User, labelColumn: 'fullName' },
    // keyType defaults to 'integer'. Use 'string' for a uuid primary key.
  },
}),

filters: (filter) => [
  filter.relation('authorId').label('Author').searchable().preload().multiple(),
]
```

| Chainable | Effect |
|---|---|
| `.searchable()` | the dropdown searches `GET /:resource/filter-rel/:key?q=` |
| `.preload()` | the first 20 options arrive on the table schema; nothing is fetched until the user types |
| `.multiple()` | value is `string[]`. The cap is 50, same as a multi-select |
| `.emptyOption(label?)` | a "None" choice (default label `None`) for a null foreign key. Works for integer and string keys. The URL value is the reserved token `_none` |
| `.optionLabel((record) => string)` | LucidSource label for the dropdown and the chip. ApiSource rejects this when the resource is defined |
| `.optionsQuery<RelatedQ>((query) => …)` | LucidSource scope for the dropdown and the selected-id check, on the related model. Not the resource's `QueryOf`. Pass `LucidQuery<typeof User>` for an author filter. Omitted, `RelatedQ` is `unknown`. ApiSource rejects this the same way |
| `.query((query, value) => …)` | replaces the generated callback. Inside `defineResource` the query is the resource source's. The value still contains `_none` when that choice is selected |

A missing `relations` entry throws from `defineResource`, naming the filter. `.options()` throws on a relation filter, because the options are not a static list. `.default()` must be an id of the relation's key type. The id is not checked against the database until the request: a stale default is dropped then, and it is not echoed.

`parseFilterInput` only checks shape. It coerces each value to a string, de-dupes, drops `_none` unless `.emptyOption()` is set, drops a non-integer id when `keyType` is `integer` (so `authorId=abc` never reaches a Postgres integer column), and applies the 50-value cap. Whether the id exists, and whether `.optionsQuery()` returns it, is a separate step, `resolveRelationFilters`, which runs before `list()`.

That step makes one `whereIn` per relation filter that has selected ids. Ids the lookup does not return are removed from the value and from the echo. The same query builds `selectedLabels`, using `.optionLabel()` when set and `labelColumn` otherwise. Preload is one more capped query per preloaded filter. The two run together (`Promise.all`) and both finish before `list()`. There is never one query per value or per row. On LucidSource a deleted id is dropped. On an ApiSource that does not implement `optionLabels`, the id cannot be checked, so it is forwarded and the chip shows the raw id.

`.emptyOption()` is `whereNull`, or `whereNull` plus `orWhereIn` when real ids are selected too. That callback is the filter's default `.query()`, and LucidSource already runs every callback inside its own `where` group, so the `or` stays next to search and the other filters. `_none` alone is just `whereNull`. The token is fixed and reserved for every key type, the same way Filament reserves one empty-option token. `parseFilterInput` strips `_none` before it checks the key type and before any `whereIn`, so a real row whose id is the string `_none` cannot be selected. An empty `filter[key]=` still means cleared, as it does for every other filter.

ApiSource forwards the value as a query param (`authorId=7`, `authorId[]=7&authorId[]=_none`) and loads options from `GET base/rel/:key?limit=20`. The filter route still slices the response to 20 when the upstream ignores `limit`, and the client shows "Type to search to see more." once that page is full. `optionLabels` is one request, `GET base/rel/:key/labels?id=1&id=2`. A `404` means the upstream has no label route: the ids stay, and the chip uses the label from the option that was picked, then the raw id. `.optionsQuery()` and `.optionLabel()` require `supportsLookupCallbacks`, which ApiSource does not set, so declaring either throws at `defineResource`. Declare the key on `ApiSource`'s `relations` config or the filter throws the same way a missing Lucid relation does.

The dropdown for a filter is `GET /:resource/filter-rel/:key?q=`, registered beside `GET /:resource/rel/:field`. The form route still reads the source's `relations` entry. The filter route reads that filter's own `optionsQuery`, `optionLabel`, preload, and search, so a form field and a filter can share a key and still scope the lookup differently. Both return at most 20 matches. Without `.searchable()`, the client lists that page and, once the cap is hit, shows "Type to search to see more." Embedded relation tables use the child resource's route. `ScopedSource` forwards `options` and `optionLabels` to the inner source, and the owner foreign key is not part of that lookup.

Filament 5 has no filter generator, so there is no `make:dashkit:filter` command.

`.multiple()` and `.default()` throw when the filter is defined if the type does not match, and the definition is left as it was. A bare `filter.ternary('featured')` uses the labels Yes, No, and All. Duplicate keys in one resource throw from `defineResource`. On an `ApiSource`, a key of `skip`, `limit`, `q`, `sort`, or `dir` throws there too.

Applied values travel as `?filter[status][]=draft&filter[status][]=published` and `?filter[featured]=true` (bracket notation — namespaced so filter keys can't collide with `page` / `sort` / `q`). One parser, `parseFilterInput`, serves the index and embedded relation tables. It keeps only declared keys, accepts a string, an array, or an index-object, and coerces per type. A ternary maps `'true'` and `'false'` to a boolean and drops anything else.

**Absent vs cleared.** No `filter[key]` in the URL means the default applies, and its chip shows. `filter[key]=` (present but empty) means the user cleared it, so the default stays off. The echo uses `''` for that key so the next visit can send it again. Removing a chip for a filter that has a default writes the empty value. **Reset filters** removes every `filter[...]` param, which brings the defaults back, and leaves `q` in place.

Changing a filter returns to page 1. The same helper builds the query for the index and for relation tables (namespaced under `rel`).

## Filter indicators

Chip text is computed on the server by `buildFilterIndicators` and sent as `TableSchema.filterIndicators`: `{ filter, label, removeField?, removable }[]`. The callbacks stay on the server. Select, ternary, and relation chips keep the text they had before: `Status: Draft, Published`, `Featured: Featured`, `Author: No author, Dana Levi`. A multi-select is still one chip.

`.indicator('Overdue')` replaces that generated label on any filter, including select and ternary. `.indicateUsing((data, indicate) => …)` builds the chips from the filter's value. It may return a string, one `Indicator`, an array of those (falsy entries are dropped), or `null`. `indicate('Price ≥ 10').removeField('min')` clears only that field. `.removable(false)` hides the remove button. Reset still clears it. A `removeField` that is not one of the filter's fields throws when the table is built. A throw inside `indicateUsing` is not caught.

The typed `indicate` is the second argument. Its `removeField` only accepts keys of that filter's data. The exported `indicator()` helper is untyped.

## Empty state

```ts
emptyState: {
  heading: 'No posts yet',
  description: 'Write your first post to get started.',
  icon: 'file-text',
},
```

`emptyState` sits on the resource, next to `table`. All three fields are optional. An empty heading or description throws when the resource is defined. `icon` is any Lucide icon name, checked with the same `assertIconName` list as `column().icon()`, and it throws with the same wording. Relation tables use the child resource's `emptyState`.

The server sends `meta.emptyState` only when `pagination.total === 0`. It is omitted when the table has rows, and also when the page is empty only because `page` is past the last row (`total` stays above zero). The payload is the resolved copy, not the raw config:

| `total === 0` and… | `variant` | heading |
|---|---|---|
| no search, and no removable chip | `empty` | configured heading, or `No ${label}` |
| search, and no removable chip | `filtered` | `No ${label} match your search` |
| at least one removable chip | `filtered` | `No ${label} match your filters` |

`label` is the nav item's label: `nav.label`, or `humanize(name)` when the resource does not set one, then lowercased. `blog_posts` with no nav label is `No blog posts`. A nav label `Stories` is `No stories` and is not humanized again. A default filter that shows a removable chip (`Visibility: Public`) counts as filtered, so Clear filters has something to clear. A `.removable(false)` chip does not. A configured heading, description, and icon replace the `empty` copy only. The `filtered` heading stays generic, and it carries neither the description nor the icon.

The `empty` variant shows New when `meta.abilities.create` is true. A read-only relation table (the view page) already has that flag false, so it shows no New. The link is `meta.urls.create`, which for an embedded table is the relation collection's create URL. The `filtered` variant shows Clear filters and not New. Clear filters and the toolbar's Reset filters both call `apply('reset')`, and ResourceTable is the only visit. Reset leaves `q`. Clear passes `{ search: true }`, so it also drops `q`. On an embedded table that visit reloads only the relations prop and replaces the `rel[...]` query. There is no second reset path and no extra query.

## Checkbox filters

`filter.checkbox('allowComments')` is a one-click boolean. `.query((query) => …)` runs only when the box is on, and the callback takes no value. `.toggle()` renders a switch. The chip is the filter label, or `.indicator('Comments open')`, and it shows only while the box is on. On LucidSource a checkbox with no `.query()` throws when the resource is defined, because the source would otherwise fall back to `where(key, value)`. ApiSource forwards `allowComments=true` and does not need a callback.

## Custom form filters

`filter.form(key, fields)` builds a filter from `field.text`, `field.number`, `field.select`, `field.date`, and `field.checkbox`. Anything else is a type error and throws when the filter is defined. So do duplicate field names and a name that contains `[` or `]`.

```ts
filter
  .form('price', [field.number('min'), field.number('max')])
  .query((query, { min, max }) => {
    if (min != null) query.where('price', '>=', min)
    if (max != null) query.where('price', '<=', max)
  })
  .indicateUsing(({ min, max }, indicate) => [
    min != null && indicate(`Price ≥ ${min}`).removeField('min'),
    max != null && indicate(`Price ≤ ${max}`).removeField('max'),
  ])
```

Inside `filters: (filter) =>`, `query` is the source's query and `data` is inferred from the fields. Every declared key is present. A missing value is `null`, so destructuring is safe. Numbers are numbers and checkboxes are booleans. The URL is `filter[price][min]=10&filter[price][max]=20`. An unknown sub-key is dropped. An array sub-value is dropped. An invalid value is dropped. `filter[price][min]=` clears that field and its default does not come back. `filter[price]=` clears the whole filter. A per-field `.default()` applies only when that field is absent.

The popover renders those fields with the same field resolver as a resource form. Text and number inputs commit on blur or Enter.

On LucidSource a form filter with no `.query()` throws at `defineResource`. ApiSource ignores the callback and forwards each field as `price[min]=10`.

## Date range filter

`filter.dateRange('publishedAt', { column: 'published_at' })` is a form filter with `from` and `until` date fields and two removable chips (`Published from Oct 1, 2026`, `Published until Oct 15, 2026`). The column defaults to the filter key. Pass `{ column }` when the database column is snake_case. With no `.query()`, the source applies the range. A custom `.query()` replaces that and receives the raw `{ from, until }` strings. There is no third callback argument.

Day bounds use the process `TZ` environment variable (Adonis `.env` `TZ`), falling back to UTC when it is unset or not a real zone. Datetime cells still format in the browser. The range is half-open in that timezone: `column >= startOfDay(from)` and `column < startOfDay(until + 1 day)`. A row at 23:30 on the `until` day is included. `{ time: true }` compares the exact instants with `>=` and `<=`. If `from` is after `until`, both values are kept and nothing is swapped.

LucidSource formats each bound from `query.client.dialect.name`. On Postgres it binds a UTC instant with an offset (`DateTime#toUTC().toISO()`, for example `2026-09-30T21:00:00.000Z`) and compares the column directly, so a `timestamptz` index stays usable. The database session time zone does not move the bound. A `timestamp without time zone` column ignores the offset and compares as wall time. Use `timestamptz`, which is what Lucid `table.timestamp()` creates on Postgres. sqlite, mysql, and any other dialect bind `yyyy-MM-dd HH:mm:ss` in the app timezone, the wall time Lucid stores for those columns.

ApiSource forwards the raw strings (`createdAt[from]=2026-10-01&createdAt[until]=2026-10-15`). It does not send instants. The upstream applies the same half-open rule in the app timezone. `.query()` is ignored on ApiSource.

Select and ternary filters are part of the single list query. A relation filter adds at most one label lookup and, when preloaded, one options query, as described above — still not one query per row. Relation tab badges stay the unfiltered count for that owner; filtering the active table does not add a count query per tab.

LucidSource applies a `.query()` callback inside its own `where` group, so an `orWhere` cannot leak into search, the owner scope, or another filter. Without a callback it uses `where` for a string or boolean and `whereIn` for an array. An object value with no callback throws. ApiSource ignores `.query()` and forwards the value: booleans as `true` / `false`, arrays as repeated `key[]` params, and a form record as `key[field]`. That limit is the point of the data-source seam — an HTTP API has no query builder to hand the callback. Indicators add no query.

## Row actions & bulk selection

- **Row actions**: plain, confirm, and modal-form actions from the resource. A row renders one only when `row.actions` includes its name. A form action's spec is `form: 'lazy'` plus `formUrl`, built once for the table; the modal fetches the filled nodes when it opens. View renders when `row.abilities.view` is true; Edit when `row.abilities.update` is true. The Actions column stays even when a row has nothing to show.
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
  disabledActions?: Record<string, string> // omitted when empty
}
```

The server computes that per row: `can('view' | 'update' | 'delete', record)` plus `resolveActionAccess` for each row action, including form actions (`.visible()` / `.hidden()` first, then the ability). A disabled row action is still only a name in `disabledActions`. The shared spec keeps `formUrl` for the rows that are allowed; the disabled button is rendered from the bare spec and does not fetch the form. A read-only table — a relation manager on a view page — still asks `can('view', row)` and forces `update` and `delete` to false with `actions: []`, so View can remain while Edit and row actions cannot. On the owner's edit page the embedded table uses the **child** resource's hook for every ability.

A denied row action is hidden. `.authorizationTooltip()` keeps a record action visible but disabled when the denial includes a message; the name is in `disabledActions` and not in `actions`. Header and bulk actions stay hidden. If a row action still returns 403 (the record or the policy changed after render), the client shows the response message in an error toast and re-fetches the table.
