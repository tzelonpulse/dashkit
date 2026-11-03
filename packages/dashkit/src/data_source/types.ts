/**
 * A parsed filter value. A single select is a string, a multi-select is a
 * string[], and a ternary is a boolean. `''` is only an echo sentinel for
 * "the user cleared this key" and is never sent to a source.
 */
export type FilterValue = string | string[] | boolean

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

export interface DataSource<T = Record<string, unknown>> {
  list(params: ListParams): Promise<Page<T>>
  find(id: string | number): Promise<T | null>
  create(input: Record<string, unknown>): Promise<T>
  update(id: string | number, input: Record<string, unknown>): Promise<T>
  delete(id: string | number): Promise<void>
  /** Async options for relation-select / dependent fields */
  options?(field: string, query: string): Promise<RelationOption[]>
  /** Resolve the display label for a current value (schema build time) */
  optionLabel?(field: string, value: unknown): Promise<string | null>
}
