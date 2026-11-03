# Data sources

The deliberate difference from Filament: **the data source is an interface, not an assumption.** A resource never talks to Lucid directly — it talks to a `DataSource`. ORM-backed and API-backed resources implement the same contract and are indistinguishable to the schema builders, handlers, and every field type. Create/edit/validate/paginate/actions work identically for both.

## The contract

```ts
type FilterValue = string | string[] | boolean

interface ListParams {
  page: number
  perPage: number
  sort?: { key: string; dir: 'asc' | 'desc' }
  filters?: Record<string, unknown>   // intent — each source interprets
  // .query() callbacks, keyed by filter. Lucid runs them; an API ignores them.
  filterQueries?: Record<string, (query: unknown, value: FilterValue) => void>
  search?: string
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

interface DataSource<T = Record<string, unknown>> {
  list(params: ListParams): Promise<Page<T>>
  find(id: string | number): Promise<T | null>
  create(input: Record<string, unknown>): Promise<T>
  update(id: string | number, input: Record<string, unknown>): Promise<T>
  delete(id: string | number): Promise<void>
  // relation-select and relation-filter support (optional):
  options?(field: string, query: string, opts?: RelationLookupOptions): Promise<Array<{ value: unknown; label: string }>>
  optionLabel?(field: string, value: unknown): Promise<string | null>   // one form value
  // One lookup for every selected relation-filter id. Missing keys are dropped.
  optionLabels?(field: string, values: string[], opts?: RelationLookupOptions): Promise<Map<string, string>>
  hasRelation?(key: string): boolean
  relationKeyType?(key: string): 'integer' | 'string'
}
```

`ListParams` is *intent*: a source maps what it can (Lucid pushes into SQL; an API can only do what its endpoints support) and ignores the rest.

## LucidSource

```ts
new LucidSource(Post, {
  searchable: ['title', 'body'],   // columns free-text search covers
  relations: {                     // relation-select backing, keyed by FIELD key
    authorId: { model: () => User, labelColumn: 'fullName', keyType: 'integer' },
  },
})
```

- `list`: search → `whereILike` over `searchable`; filters → `where` for a string or boolean and `whereIn` for an array, unless `filterQueries[key]` is set. Each callback runs inside `query.where((sub) => fn(sub, value))`, so an `orWhere` stays in that group. Sort → `orderBy`; pagination via Lucid's `paginate` (typed totals).
- Dates: VineJS validators emit JS `Date`; Lucid dateTime columns want luxon `DateTime` — LucidSource coerces on create/update, so neither validators nor models need glue.
- <a name="relations"></a>`relations`: powers `field.relation(key)` and `filter.relation(key)`. `options` runs `whereILike` on the related model's `labelColumn` (limit 20, no N+1, never a join) and applies `opts.scope` / `opts.label` when a relation filter passed them. `optionLabel` resolves one form value at schema-build time. `optionLabels` resolves every selected filter id in one `whereIn`; ids the scope does not return are omitted from the map and the filter drops them. `keyType` defaults to `integer`. The `model` reference is lazy (`() => User`) to dodge circular imports.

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
GET    base/rel/:field?q           → { items: [{ value, label }] }   (only if relations are used)
```

Filters forward as query params. A string is `category=kitchen`. A boolean is `featured=true` or `featured=false`. An array is repeated `category[]` params, added with `append` so values are not overwritten. A relation filter is the same, and the empty-relation token is sent literally (`authorId=_none` or `authorId[]=_none`). The token is not configurable. `.query()` callbacks are ignored: the upstream only sees the value. `options` still calls `/rel/:field` and ignores `opts.scope` and `opts.label`. ApiSource does not implement `optionLabels`. A selected id is forwarded as-is and the chip shows the raw id, because the source cannot check that the related record exists. `defineResource` throws when an ApiSource filter key is `skip`, `limit`, `q`, `sort`, or `dir`, when a relation filter key is missing from `relations`, and when that filter calls `.optionsQuery()` or `.optionLabel()`. `total` from the upstream gives real whole-dataset pagination. `apps/api-example` is a complete reference upstream (it honors `category`, repeated `category[]`, and `featured=true|false`). The admin-example products stub also honors `brandId` / `brandId[]` / `_none` and `GET /products/rel/brandId`.

## Writing your own

Implement the interface — that's it. Sources can even be **mixed within one resource** conceptually (each method is independent). Test reference: `packages/dashkit/tests/api_source.spec.ts` drives a source against an in-process HTTP server; `apps/admin-example/tests/functional/dashkit/api_source_resource.spec.ts` proves a source through the entire dashkit stack.

## Capability caveats (be honest about them)

- Search/filter/sort semantics differ by source — Lucid gets SQL; an API gets whatever its endpoint supports.
- No cross-source joins: `relation-select` against an API requires the upstream to expose the `rel/:field` lookup.
- File-field promotion currently assumes handler-level wiring (see [uploads](uploads.md)) and works with any source, since the stored value is just a string key.
