/**
 * A parsed filter value. A single select is a string, a multi-select is a
 * string[], and a ternary is a boolean. A form filter is a record of its
 * fields. `''` is only an echo sentinel for "the user cleared this key"
 * and is never sent to a source. A cleared form field is `''` inside the
 * record so that one field can stay cleared.
 */
export type FilterValue =
  | string
  | string[]
  | boolean
  | Record<string, string | number | boolean | null>

/**
 * The seam that keeps dashkit source-agnostic: a Resource never talks to
 * Lucid (or an API) directly — only to a DataSource. ListParams is intent;
 * each source maps what it can and ignores the rest.
 *
 * `filterQueries` carries `.query()` callbacks keyed by filter. LucidSource
 * runs each one inside its own `where` group. ApiSource ignores them.
 * A foreign key pinned by ScopedSource stays a plain filter value, with no
 * callback, so the owner scope cannot be replaced.
 */
export interface ListParams {
  page: number
  perPage: number
  sort?: { key: string; dir: 'asc' | 'desc' }
  filters?: Record<string, unknown>
  filterQueries?: Record<string, (query: unknown, value: FilterValue) => void>
  search?: string
}

export interface Page<T> {
  rows: T[]
  /** Total across the WHOLE source, not just this page */
  total: number
  page: number
  perPage: number
}

export interface RelationOption {
  value: unknown
  label: string
}

/**
 * How many relation options a dropdown or a preload ships at once.
 * Search narrows that page; it does not raise the cap.
 */
export const RELATION_OPTIONS_LIMIT = 20

/**
 * Extra arguments for `options` / `optionLabels`. LucidSource applies
 * `scope` and `label`. ApiSource ignores them and calls `/rel/:field`.
 * `scope` receives the related model's query builder.
 */
export interface RelationLookupOptions {
  scope?: (query: any) => void
  label?: (record: any) => string
  limit?: number
}

/**
 * Query type of a data source. LucidSource carries its model query builder.
 * ApiSource carries the filter params object it forwards. A source that
 * does not narrow the parameter stays `unknown`.
 *
 * The conditional uses `any` only to ignore the row type. `Q` itself is the
 * source's query type, which is `unknown` when the source does not narrow it.
 */
export type QueryOf<S> = S extends DataSource<any, infer Q> ? Q : never

export interface DataSource<T = Record<string, unknown>, TQuery = unknown> {
  /**
   * Type carrier for `QueryOf`. Not set and not read at runtime. LucidSource
   * fixes it to `LucidQuery`. ApiSource fixes it to its filter params object.
   */
  readonly query?: TQuery
  list(params: ListParams): Promise<Page<T>>
  find(id: string | number): Promise<T | null>
  create(input: Record<string, unknown>): Promise<T>
  update(id: string | number, input: Record<string, unknown>): Promise<T>
  delete(id: string | number): Promise<void>
  /**
   * Async options for relation-select fields and relation filters.
   * `opts` carries a filter's own scope and label. Sources that cannot
   * apply them ignore `opts`.
   */
  options?(field: string, query: string, opts?: RelationLookupOptions): Promise<RelationOption[]>
  /** Resolve the display label for one current value (forms). */
  optionLabel?(field: string, value: unknown): Promise<string | null>
  /**
   * Labels for every selected relation-filter value, in one lookup.
   * Keys are the string ids that exist in scope. Missing keys are ids
   * the caller must drop. Sources that cannot check existence omit this.
   */
  /**
   * Labels for every selected relation-filter id, in one lookup.
   * A `Map` means the source checked existence: missing keys are dropped.
   * `null` means this source cannot resolve labels. The caller keeps the
   * ids, and the client uses the label that was picked, then the raw id.
   */
  optionLabels?(
    field: string,
    values: string[],
    opts?: RelationLookupOptions
  ): Promise<Map<string, string> | null>
  /** True when this source's `relations` config has `key`. */
  hasRelation?(key: string): boolean
  /** Primary-key type for a configured relation. Integer when omitted. */
  relationKeyType?(key: string): 'integer' | 'string'
  /**
   * The source can run `.optionsQuery()` and `.optionLabel()`. LucidSource
   * sets this. ApiSource does not. `defineResource` reads the flag instead
   * of the source's class.
   */
  supportsLookupCallbacks?: boolean
  /**
   * Filter keys that collide with this source's own list parameters.
   * ApiSource sets `skip`, `limit`, `q`, `sort`, and `dir`.
   */
  reservedFilterKeys?: readonly string[]
  /**
   * The source falls back to `where(key, value)` when a filter has no
   * callback. That comparison cannot take an object, and a checkbox has
   * no column value of its own. LucidSource sets this. A `form()` or
   * `checkbox()` filter without `.query()` then throws when the resource
   * is defined. ApiSource leaves it unset and forwards the value.
   * `defineResource` reads the flag. It does not check the source's class.
   */
  requiresFilterQuery?: boolean
}
