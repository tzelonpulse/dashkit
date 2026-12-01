# Data sources

The deliberate difference from Filament: **the data source is an interface, not an assumption.** A resource never talks to Lucid directly — it talks to a `DataSource`. ORM-backed and API-backed resources implement the same contract and are indistinguishable to the schema builders, handlers, and every field type. Create/edit/validate/paginate/actions work identically for both.

## The contract

```ts
type FilterValue = string | string[] | boolean | Record<string, string | number | boolean | null>

interface ListParams {
  page: number
  perPage: number
  sort?: { key: string; dir: 'asc' | 'desc' }
  // Beside sort, not folded into it. dir defaults to asc.
  // preload is this request's relation, not source state. count and aggregate ignore group.
  group?: { key: string; dir: 'asc' | 'desc'; preload?: string }
  filters?: Record<string, unknown>   // intent — each source interprets
  // .query() callbacks, keyed by filter. Lucid runs them; an API ignores them.
  filterQueries?: Record<string, (query: unknown, value: FilterValue) => void>
  search?: string
}

type AggregateParams = Pick<ListParams, 'filters' | 'filterQueries' | 'search'> & {
  aggregates: Array<{ alias: string; fn: 'sum' | 'avg' | 'count'; column: string }>
}

interface Page<T> {
  rows: T[]
  total: number   // across the WHOLE source, not just this page
  page: number
  perPage: number
}

interface RelationLookupOptions {
  scope?: (query: any) => void   // Lucid query builder; ApiSource ignores it
  label?: (record: any) => string
  limit?: number                 // default 20 (RELATION_OPTIONS_LIMIT)
}

interface DataSource<T = Record<string, unknown>, TQuery = unknown> {
  readonly query?: TQuery   // type carrier for QueryOf. Not set at runtime

  list(params: ListParams): Promise<Page<T>>
  find(id: string | number): Promise<T | null>
  create(input: Record<string, unknown>): Promise<T>
  update(id: string | number, input: Record<string, unknown>): Promise<T>
  delete(id: string | number): Promise<void>
  // relation-select and relation-filter support (optional):
  options?(field: string, query: string, opts?: RelationLookupOptions): Promise<Array<{ value: unknown; label: string }>>
  optionLabel?(field: string, value: unknown): Promise<string | null>   // one form value
  // One lookup for every selected id. null means "cannot resolve" (keep the ids).
  optionLabels?(field: string, values: string[], opts?: RelationLookupOptions): Promise<Map<string, string> | null>
  hasRelation?(key: string): boolean
  relationKeyType?(key: string): 'integer' | 'string'
  supportsLookupCallbacks?: boolean   // LucidSource true; required for .optionsQuery() / .optionLabel()
  reservedFilterKeys?: readonly string[]  // ApiSource: skip, limit, q, sort, dir
  searchColumns?: readonly string[]       // LucidSource: the searchable config
  count?(params: ListParams): Promise<number>  // same constraints as list, no page of rows
  // Same constraints as list, no page or sort. One query for every summary.
  // Aliases are generated (a0, a1, ...). ApiSource omits this.
  aggregate?(params: AggregateParams): Promise<Record<string, number | null>>
  // LucidSource throws when the model has no such column. defineResource
  // calls it for each summarized column. ApiSource omits it.
  columnName?(attribute: string): string
  manyToMany?(relation: string, options?): ManyToManyCapability<any>
}
```

`ListParams` is *intent*: a source maps what it can (Lucid pushes into SQL; an API can only do what its endpoints support) and ignores the rest.

`QueryOf<S>` is the source's query type. `LucidQuery<M>` is the Lucid model query builder. `ApiFilterQuery` is `Record<string, FilterValue>`, the params object ApiSource forwards. Inside `defineResource`, `filters: (filter) =>` types `.query()` as that query. `.optionsQuery()` is the related model's builder and takes its own type argument. Outside `defineResource`, `.query()` is `unknown` until you pass `LucidQuery`. Never pass a type argument to `defineResource`. The row type comes from the source.

## LucidSource

```ts
new LucidSource(Post, {
  searchable: ['title', 'body'],   // columns free-text search covers
  relations: {                     // relation-select backing, keyed by FIELD key
    authorId: { model: () => User, labelColumn: 'fullName', keyType: 'integer' },
  },
})
```

- `list`: search → `whereILike` over `searchable`; filters → `where` for a string or boolean and `whereIn` for an array, unless `filterQueries[key]` is set. Each callback runs inside `query.where((sub) => fn(sub, value))`, so an `orWhere` stays in that group. Sort → `orderBy`; pagination via Lucid's `paginate` (typed totals). A group is ordered first, nulls last, then the user's sort, then the primary key (the key is added only while a group is active). The group column and the primary key are both mapped with `columnName`, the same lookup `aggregate` uses, and an unknown column throws when the resource is defined. `assertGroup` checks the column and, when the group called `.preload()`, that the relation exists. It stores nothing. `list` preloads `params.group.preload` for that request only, so two resources can share one source without one group's relation leaking into the other. Put an index on the group column. `count` and `aggregate` ignore `group` (`aggregate` already calls `clearOrder()`). postgres, sqlite, and mysql are the supported dialects for nulls-last ordering. Any other dialect throws.
- `count`: the same search and filters, one `count('* as total')`. Relation-tab badges call it. Many-to-many count is a separate query on the pivot table only (`ManyToManyCapability.count`). Lucid's own `query.count()` returns rows, not a number. The total is `row.$extras.total`, and Postgres returns that as a string. `LucidSource.count()` converts it with `Number`. A dashboard stat can return either the number or the numeric string. See [Dashboards](dashboard.md).
- `aggregate`: one `select` with every `sum`, `avg`, and `count`, on the same helper as `list` and `count` (search, filters, filter callbacks, and any model scope). `buildTable` runs it with `Promise.all` beside `list`, so a summarized resource adds one query and a resource with no summaries adds none. Column keys are mapped through the model's column definitions. An unknown column throws when the resource is defined (`columnName`). `count` is `COUNT(column)`, so nulls in that column are skipped. Postgres returns `sum` and `avg` as strings. Every result goes through `Number`, which is not exact for integers above 2^53. An empty set is `null` for sum and avg, and `0` for count. A failure fails the request the same way a failing `list` does. Per-page and per-group summaries are out of scope.
- `manyToMany(relation)`: Lucid `owner.related(relation)` for list, attach, detach, unattached `options` (`whereNotIn` subquery), `attached`, `present` (one `whereIn`, plus `attachQuery`), and `findMany` (one `whereIn` for bulk detach). The model relation must be `manyToMany`. Pivot field names must be in `pivotColumns`. The relation is booted before those column names are read.
- Dates: VineJS validators emit JS `Date`; Lucid dateTime columns want luxon `DateTime` — LucidSource coerces on create/update, so neither validators nor models need glue.
- <a name="relations"></a>`relations`: powers `field.relation(key)` and `filter.relation(key)`. `options` runs `whereILike` on the related model's `labelColumn` (limit 20, no N+1, never a join) and applies `opts.scope` / `opts.label` when a relation filter passed them. `optionLabel` resolves one form value at schema-build time. `optionLabels` resolves every selected filter id in one `whereIn`; ids the scope does not return are omitted from the map and the filter drops them. `supportsLookupCallbacks` is `true`. `keyType` defaults to `integer`. The `model` reference is lazy (`() => User`) to dodge circular imports.

## ApiSource

```ts
new ApiSource('http://localhost:3335/products', {
  headers: { authorization: '…' },
  relations: { brandId: { keyType: 'integer' } },  // keys filter.relation() may use
})
```

Speaks plain REST; the upstream must expose:

```
GET    base?skip&limit&q&sort&dir  → { items: T[], total: number }
GET    base/:id                    → T           (404 → find() returns null)
POST   base                        → T
PUT    base/:id                    → T
DELETE base/:id
GET    base/rel/:field?q&limit     → { items: [{ value, label }] }   (only if relations are used)
GET    base/rel/:field/labels?id&id  → { items: [{ value, label }] }  (404 = labels are not implemented)
```

Filters forward as query params. A string is `category=kitchen`. A boolean is `featured=true` or `featured=false`. An array is repeated `category[]` params, added with `append` so values are not overwritten. A form filter is nested: `price[min]=10&price[max]=20`, and a date range is the raw strings `createdAt[from]=2026-10-01&createdAt[until]=2026-10-15` (not offset instants; the upstream applies the app timezone). Null fields are omitted. A relation filter is the same as a string or array, and the empty-relation token is sent literally (`authorId=_none` or `authorId[]=_none`). The token is not configurable and is reserved for every key type. `.query()` callbacks are ignored: the upstream only sees the value. `requiresFilterQuery` is unset, so a form or checkbox filter does not need a callback. `options` calls `/rel/:field` with `limit` (default 20) and slices the body to that limit. Scope and label callbacks are ignored, and `supportsLookupCallbacks` is unset, so `.optionsQuery()` and `.optionLabel()` throw at `defineResource`. `optionLabels` is one request for every selected id. A `404` returns `null`: the ids stay, and the chip uses the picked option's label, then the raw id. When the route exists, ids it does not return are dropped. `defineResource` throws when a filter key is one of `reservedFilterKeys` (`skip`, `limit`, `q`, `sort`, `dir`) or when a relation filter key is missing from `relations`. `manyToMany()` throws `ApiSource does not support many-to-many ("…"). ApiSource is HasMany-only.` Declaring `belongsToMany` on an ApiSource fails at boot with that message. A source that omits the method fails with `belongsToMany("…") requires a source with manyToMany()`. ApiSource has no `count()`; badges fall back to `list`. ApiSource has no `aggregate()` yet, so column summaries are not supported. A resource may still call `.summarize()`. `summaries` is left off `TableSchema`, and the client renders no summary row and no error. ApiSource can sort by one column. While a group is active it sends that key as `sort` and `dir`, and it drops the user's sort, including a hand-edited URL that sends both. The table headers are not sortable for that response. Where nulls land is up to the upstream API. This source does not add `NULLS LAST`. `total` from the upstream gives real whole-dataset pagination. The upstream must honor `limit` up to 100. dashkit never asks for more than that. `apps/api-example` caps `limit` at 100, and so does the list path of the admin-example products stub. The stub's `/rel/:field` route still ignores `limit` on purpose. The relation-options cap stays in ApiSource. `apps/api-example` honors `category`, repeated `category[]`, `featured=true|false`, `inStock=true`, `price[min]` / `price[max]`, a half-open `createdAt[from]` / `createdAt[until]` in the process `TZ`, `brandId` / `brandId[]` / `_none`, `GET /products/rel/brandId`, and `GET /products/rel/brandId/labels`. The admin-example products stub does the same and ignores `limit`, so the cap is enforced in ApiSource and on the filter route.

## Writing your own

Implement the interface — that's it. A custom source that sets `requiresFilterQuery` must apply `dateRanges`. A custom source must order by `group` before `sort`, with nulls last in both directions, and then by a unique key so a page boundary inside one group stays stable. `count` and `aggregate` ignore `group`. Sources can even be **mixed within one resource** conceptually (each method is independent). Test reference: `packages/dashkit/tests/api_source.spec.ts` drives a source against an in-process HTTP server; `apps/admin-example/tests/functional/dashkit/api_source_resource.spec.ts` proves a source through the entire dashkit stack.

## Capability caveats (be honest about them)

- Search/filter/sort semantics differ by source — Lucid gets SQL; an API gets whatever its endpoint supports.
- No cross-source joins: `relation-select` against an API requires the upstream to expose the `rel/:field` lookup.
- File-field promotion currently assumes handler-level wiring (see [uploads](uploads.md)) and works with any source, since the stored value is just a string key.
