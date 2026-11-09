import type {
  AggregateParams,
  DataSource,
  ListParams,
  Page,
  RelationLookupOptions,
  RelationOption,
} from './types.ts'

/**
 * Pins a DataSource to one owner. Every read and write carries the foreign
 * key, and a row that belongs to someone else is treated as missing.
 * The inner source still decides what a filter means (a Lucid `where`, an
 * API query param).
 */
export class ScopedSource<T, TQuery = unknown> implements DataSource<T, TQuery> {
  /** Type carrier for `QueryOf`. Not set at runtime. */
  declare readonly query?: TQuery
  /**
   * Set only when the inner source implements `aggregate`. An ApiSource
   * child then still has no capability, so the table omits summaries.
   */
  aggregate?: (params: AggregateParams) => Promise<Record<string, number | null>>

  constructor(
    private inner: DataSource<T, TQuery>,
    private foreignKey: string,
    private ownerId: string | number
  ) {
    if (inner.aggregate) {
      const aggregate = inner.aggregate.bind(inner)
      this.aggregate = (params) => aggregate(this.withOwnerScope(params))
    }
  }

  list(params: ListParams): Promise<Page<T>> {
    return this.inner.list(this.scopedParams(params))
  }

  /**
   * Same owner scope as `list`. One count when the inner source has
   * `count`; otherwise the total from a one-row page.
   */
  async count(params: ListParams): Promise<number> {
    const next = this.scopedParams(params)
    if (this.inner.count) return this.inner.count(next)
    const page = await this.inner.list({ ...next, page: 1, perPage: 1 })
    return page.total
  }

  async find(id: string | number): Promise<T | null> {
    const row = await this.inner.find(id)
    if (!row || !this.belongsToOwner(row)) return null
    return row
  }

  create(input: Record<string, unknown>): Promise<T> {
    return this.inner.create(this.withOwner(input))
  }

  async update(id: string | number, input: Record<string, unknown>): Promise<T> {
    await this.requireOwned(id)
    return this.inner.update(id, this.withOwner(input))
  }

  async delete(id: string | number): Promise<void> {
    await this.requireOwned(id)
    await this.inner.delete(id)
  }

  /**
   * Relation lookups are not owner-scoped. The filter's own `optionsQuery`
   * is the scope, and it lives on the inner source's relation config.
   */
  options(field: string, query: string, opts?: RelationLookupOptions): Promise<RelationOption[]> {
    if (!this.inner.options) {
      return Promise.reject(new Error('ScopedSource: inner source does not implement options()'))
    }
    return this.inner.options(field, query, opts)
  }

  optionLabels(
    field: string,
    values: string[],
    opts?: RelationLookupOptions
  ): Promise<Map<string, string> | null> {
    if (!this.inner.optionLabels) return Promise.resolve(null)
    return this.inner.optionLabels(field, values, opts)
  }

  hasRelation(key: string): boolean {
    return this.inner.hasRelation?.(key) ?? false
  }

  relationKeyType(key: string): 'integer' | 'string' {
    return this.inner.relationKeyType?.(key) ?? 'integer'
  }

  get supportsLookupCallbacks(): boolean | undefined {
    return this.inner.supportsLookupCallbacks
  }

  get reservedFilterKeys(): readonly string[] | undefined {
    return this.inner.reservedFilterKeys
  }

  get requiresFilterQuery(): boolean | undefined {
    return this.inner.requiresFilterQuery
  }

  get groupReplacesSort(): boolean | undefined {
    return this.inner.groupReplacesSort
  }

  private scopedParams(params: ListParams): ListParams {
    return this.withOwnerScope(params)
  }

  /**
   * The foreign key is a plain filter. A callback or a date range on that
   * key is dropped so a child filter cannot replace the owner scope.
   * `list` and `count` pass the full list params, including `group`.
   * `aggregate` passes search, filters, `dateRanges`, and the aggregates,
   * with no page, sort, or group. Grouping does not change a total.
   */
  private withOwnerScope<
    T extends Pick<ListParams, 'filters' | 'filterQueries' | 'dateRanges' | 'search' | 'group'>,
  >(params: T): T {
    const filterQueries = params.filterQueries ? { ...params.filterQueries } : undefined
    if (filterQueries) delete filterQueries[this.foreignKey]
    const dateRanges = params.dateRanges ? { ...params.dateRanges } : undefined
    if (dateRanges) delete dateRanges[this.foreignKey]

    const next: T = {
      ...params,
      filters: { ...params.filters, [this.foreignKey]: this.ownerId },
    }
    if (filterQueries && Object.keys(filterQueries).length > 0) next.filterQueries = filterQueries
    else delete next.filterQueries
    if (dateRanges && Object.keys(dateRanges).length > 0) next.dateRanges = dateRanges
    else delete next.dateRanges
    return next
  }

  private withOwner(input: Record<string, unknown>): Record<string, unknown> {
    return { ...input, [this.foreignKey]: this.ownerId }
  }

  private async requireOwned(id: string | number): Promise<T> {
    const row = await this.find(id)
    if (!row) throw new Error(`ScopedSource: record "${id}" is outside this relation`)
    return row
  }

  private belongsToOwner(row: T): boolean {
    const value = (row as Record<string, unknown>)[this.foreignKey]
    return value !== undefined && value !== null && String(value) === String(this.ownerId)
  }
}
