import type { DataSource, ListParams, ManyToManyCapability, Page, RelationLookupOptions, RelationOption } from './types.ts'

/**
 * A DataSource view of one owner's many-to-many. `list`, `find`, and
 * `count` go through the capability (pivot-aware). `create`, `update`,
 * and `delete` throw: detach removes the pivot row, never the related
 * record. Lookups delegate to the related resource's source so its
 * filters keep working.
 */
export class PivotScopedSource<T, TQuery = unknown> implements DataSource<T, TQuery> {
  /** Type carrier for `QueryOf`. Not set at runtime. */
  declare readonly query?: TQuery

  constructor(
    private capability: ManyToManyCapability<T>,
    private ownerId: string | number,
    private inner?: DataSource<T, TQuery>
  ) {}

  list(params: ListParams): Promise<Page<T>> {
    return this.capability.list(this.ownerId, params)
  }

  count(_params: ListParams): Promise<number> {
    return this.capability.count(this.ownerId)
  }

  async find(id: string | number): Promise<T | null> {
    const rows = await this.capability.findMany(this.ownerId, [String(id)])
    return rows[0] ?? null
  }

  findMany(ids: Array<string | number>): Promise<T[]> {
    return this.capability.findMany(
      this.ownerId,
      ids.map((id) => String(id))
    )
  }

  create(): Promise<T> {
    return Promise.reject(new Error(PIVOT_WRITE))
  }

  update(): Promise<T> {
    return Promise.reject(new Error(PIVOT_WRITE))
  }

  delete(): Promise<void> {
    return Promise.reject(new Error(PIVOT_WRITE))
  }

  options(field: string, query: string, opts?: RelationLookupOptions): Promise<RelationOption[]> {
    if (!this.inner?.options) {
      return Promise.reject(new Error('PivotScopedSource: inner source does not implement options()'))
    }
    return this.inner.options(field, query, opts)
  }

  optionLabels(
    field: string,
    values: string[],
    opts?: RelationLookupOptions
  ): Promise<Map<string, string> | null> {
    if (!this.inner?.optionLabels) return Promise.resolve(null)
    return this.inner.optionLabels(field, values, opts)
  }

  hasRelation(key: string): boolean {
    return this.inner?.hasRelation?.(key) ?? false
  }

  relationKeyType(key: string): 'integer' | 'string' {
    return this.inner?.relationKeyType?.(key) ?? 'integer'
  }

  get supportsLookupCallbacks(): boolean | undefined {
    return this.inner?.supportsLookupCallbacks
  }

  get reservedFilterKeys(): readonly string[] | undefined {
    return this.inner?.reservedFilterKeys
  }

  get requiresFilterQuery(): boolean | undefined {
    return this.inner?.requiresFilterQuery
  }

  get searchColumns(): readonly string[] | undefined {
    return this.inner?.searchColumns
  }

  get groupReplacesSort(): boolean | undefined {
    return this.inner?.groupReplacesSort
  }
}

const PIVOT_WRITE =
  'PivotScopedSource does not create, update, or delete related records. Use attach or detach.'
