import type { LucidModel, LucidRow, ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import type { ManyToManyRelationContract } from '@adonisjs/lucid/types/relations'
import { DateTime } from 'luxon'
import {
  RELATION_OPTIONS_LIMIT,
  type AggregateFn,
  type AggregateParams,
  type AppliedDateRange,
  type DataSource,
  type FilterValue,
  type ListParams,
  type ManyToManyCapability,
  type ManyToManyOptions,
  type Page,
  type RelationLookupOptions,
  type RelationOption,
} from './types.ts'

/**
 * Each callback runs inside its own grouped `where`, so an `orWhere` in the
 * callback cannot escape and combine with search, the owner scope, or
 * another filter. Keys without a callback use `where` for scalars and
 * booleans, and `whereIn` for arrays.
 */
function applySearch(
  query: ModelQueryBuilderContract<LucidModel>,
  search: string | undefined,
  columns: readonly string[]
) {
  if (!search || columns.length === 0) return
  query.where((builder) => {
    for (const column of columns) builder.orWhereILike(column, `%${search}%`)
  })
}

/**
 * Postgres `timestamptz` reads an offset instant as that instant, so the
 * session TimeZone does not move the bound and the column stays bare
 * (sargable). Other dialects, including sqlite and mysql, store wall time
 * in the app zone. `timestamp without time zone` ignores the offset.
 */
export function formatDateRangeBound(at: DateTime, dialect: string): string {
  if (dialect === 'postgres') {
    const iso = at.toUTC().toISO()
    if (iso) return iso
    throw new Error('LucidSource: date range bound is not a valid instant.')
  }
  return at.toFormat('yyyy-MM-dd HH:mm:ss')
}

/**
 * Postgres puts nulls last on ASC and first on DESC. SQLite does the
 * opposite. The "None" group is last in both directions on every dialect,
 * so this never uses the engine default.
 *
 * The column is bound with `??` and is never interpolated. `dir` is only
 * the two literals `asc` and `desc`.
 */
const NULLS_LAST_DIALECTS = new Set(['postgres', 'better-sqlite3', 'sqlite3', 'libsql'])
const MYSQL_DIALECTS = new Set(['mysql', 'mysql2'])

export function orderByNullsLast(
  query: ModelQueryBuilderContract<LucidModel>,
  column: string,
  dir: 'asc' | 'desc'
): void {
  const name = query.client.dialect.name
  if (NULLS_LAST_DIALECTS.has(name)) {
    query.orderByRaw(dir === 'desc' ? '?? desc nulls last' : '?? asc nulls last', [column])
    return
  }
  // A boolean null check sorts 0 before 1, so nulls stay last in both directions.
  if (MYSQL_DIALECTS.has(name)) {
    query.orderByRaw('?? is null', [column])
    query.orderBy(column, dir)
    return
  }
  throw new Error(`LucidSource: grouping isn't supported on dialect "${name}".`)
}

function applyDateRange(
  query: ModelQueryBuilderContract<LucidModel>,
  range: AppliedDateRange
): void {
  if (!range.from && !range.until) return
  const dialect = query.client.dialect.name
  query.where((sub) => {
    if (range.from) {
      sub.where(range.column, range.from.operator, formatDateRangeBound(range.from.at, dialect))
    }
    if (range.until) {
      sub.where(range.column, range.until.operator, formatDateRangeBound(range.until.at, dialect))
    }
  })
}

function applyOneFilter(
  query: ModelQueryBuilderContract<LucidModel>,
  key: string,
  value: unknown,
  filterQueries: ListParams['filterQueries'],
  dateRanges: ListParams['dateRanges']
): void {
  const callback = filterQueries?.[key]
  if (callback) {
    query.where((sub) => {
      callback(sub, value as FilterValue)
    })
    return
  }

  const range = dateRanges?.[key]
  if (range) {
    applyDateRange(query, range)
    return
  }

  if (Array.isArray(value)) {
    query.whereIn(key, value as string[])
    return
  }
  if (typeof value === 'object') {
    throw new Error(
      `LucidSource: filter "${key}" has an object value and no .query(). Form filters need a callback.`
    )
  }
  query.where(key, value as string | number | boolean)
}

function applyFilters(
  query: ModelQueryBuilderContract<LucidModel>,
  filters: Record<string, unknown> | undefined,
  filterQueries: ListParams['filterQueries'],
  dateRanges: ListParams['dateRanges']
) {
  if (!filters) return

  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value) && value.length === 0) continue
    applyOneFilter(query, key, value, filterQueries, dateRanges)
  }
}

/**
 * VineJS validators emit JS Date instances; Lucid dateTime columns expect
 * luxon DateTime. The source owns this impedance match so neither the
 * validator nor the schema layer has to care.
 */
function coerceDates(input: Record<string, unknown>): Record<string, unknown> {
  const coerced: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    coerced[key] = value instanceof Date ? DateTime.fromJSDate(value) : value
  }
  return coerced
}

export interface RelationSourceConfig {
  /** Lazy to avoid circular imports between models */
  model: () => LucidModel
  /** Model property used as the option label */
  labelColumn: string
  /**
   * Primary key type. Defaults to `integer` (Lucid increments). A string
   * key skips the integer shape check. `_none` is reserved, so
   * `.emptyOption()` is rejected for string keys.
   */
  keyType?: 'integer' | 'string'
}

export interface LucidSourceConfig {
  /** Columns free-text search applies to */
  searchable?: string[]
  /** relation-select backing, keyed by the form field key */
  relations?: Record<string, RelationSourceConfig>
}

/** Model query builder passed to a Lucid resource's filter callbacks. */
export type LucidQuery<M extends LucidModel = LucidModel> = ModelQueryBuilderContract<M>

export class LucidSource<M extends LucidModel>
  implements DataSource<InstanceType<M>, LucidQuery<M>>
{
  /** Type carrier for `QueryOf`. Not set at runtime. */
  declare readonly query?: LucidQuery<M>
  readonly supportsLookupCallbacks = true
  readonly requiresFilterQuery = true
  readonly searchColumns: readonly string[]

  constructor(
    private model: M,
    private config: LucidSourceConfig = {}
  ) {
    this.searchColumns = config.searchable ?? []
  }

  async list(params: ListParams): Promise<Page<InstanceType<M>>> {
    const { page, perPage } = params
    const query = this.prepare(params)
    this.applyListOrder(query, params)

    const result = await query.paginate(page, perPage)
    return {
      rows: result.all() as InstanceType<M>[],
      total: result.total,
      page,
      perPage,
    }
  }

  /**
   * Group, then the user's sort, then the primary key. The key is added
   * only while a group is active. `count` and `aggregate` do not call this.
   */
  private applyListOrder(query: LucidQuery<M>, params: ListParams): void {
    const group = params.group
    if (group) {
      orderByNullsLast(query, this.columnName(group.key), group.dir)
      // The relation name is on this request. The query type only names this model's relations.
      if (group.preload) query.preload(group.preload as never)
    }
    if (params.sort) query.orderBy(params.sort.key, params.sort.dir)
    if (group) query.orderBy(this.columnName(this.model.primaryKey), 'asc')
  }

  /**
   * Boot check for one group. An unknown column throws. A preload must be
   * a relation on the model. Nothing is stored: `list` reads
   * `params.group.preload`.
   */
  // fallow-ignore-next-line unused-class-member -- called from defineResource through DataSource.assertGroup
  assertGroup(group: { key: string; preload?: string }): void {
    this.columnName(group.key)
    if (!group.preload) return
    this.assertRelation(group.preload, group.key)
  }

  private assertRelation(relation: string, groupKey: string): void {
    try {
      this.model.$getRelation(relation)
    } catch {
      throw new Error(
        `LucidSource: "${this.model.name}" has no relation "${relation}" for group "${groupKey}". Declare it on the model.`
      )
    }
  }

  /** Same search and filters as `list`, one `count('* as total')`. Ignores `group`. */
  async count(params: ListParams): Promise<number> {
    const [row] = await this.prepare(params).count('* as total')
    return Number(row?.$extras?.total ?? 0)
  }

  /**
   * One select for every summary, on the same `prepare` query as `list`
   * and `count` (search, filters, filter callbacks, model scopes).
   * `clearOrder` drops any order, and `group` is not applied. Postgres
   * returns `sum` and `avg` as strings. `Number` coerces them.
   * An empty set is null for sum and avg, and 0 for count.
   */
  async aggregate(params: AggregateParams): Promise<Record<string, number | null>> {
    const query = this.prepare(params).clearSelect().clearOrder()
    for (const aggregate of params.aggregates) {
      const column = this.columnName(aggregate.column)
      applyAggregate(query, aggregate.fn, column, aggregate.alias)
    }
    const [row] = await query
    const extras = row?.$extras ?? {}
    const values: Record<string, number | null> = {}
    for (const aggregate of params.aggregates) {
      values[aggregate.alias] = readAggregate(extras[aggregate.alias], aggregate.fn)
    }
    return values
  }

  /**
   * Model attribute to database column. Throws when the model has no such
   * column, including at `defineResource`, before a request.
   */
  columnName(attribute: string): string {
    if (!this.model.$hasColumn(attribute)) {
      throw new Error(`LucidSource: "${this.model.name}" has no column "${attribute}".`)
    }
    const column = this.model.$getColumn(attribute)
    if (!column) {
      throw new Error(`LucidSource: "${this.model.name}" has no column "${attribute}".`)
    }
    return column.columnName
  }

  /**
   * Many-to-many through `owner.related(name)`. Throws unless the model
   * relation is `manyToMany` and every pivot field is a pivot column.
   */
  manyToMany(relation: string, options: ManyToManyOptions = {}): ManyToManyCapability<any> {
    return new LucidManyToMany(this.model, relation, options)
  }

  /** Search, filters, and filter callbacks. `list`, `count`, and `aggregate` share it. */
  private prepare(params: Pick<ListParams, 'filters' | 'filterQueries' | 'dateRanges' | 'search'>) {
    const query = this.model.query()
    applySearch(query, params.search, this.searchColumns)
    applyFilters(query, params.filters, params.filterQueries, params.dateRanges)
    return query
  }

  async find(id: string | number): Promise<InstanceType<M> | null> {
    const row = await this.model.find(id)
    return row as InstanceType<M> | null
  }

  async create(input: Record<string, unknown>): Promise<InstanceType<M>> {
    const row = await this.model.create(coerceDates(input) as Parameters<M['create']>[0])
    return row as InstanceType<M>
  }

  async update(id: string | number, input: Record<string, unknown>): Promise<InstanceType<M>> {
    const row: LucidRow = await this.model.findOrFail(id)
    row.merge(coerceDates(input))
    await row.save()
    return row as InstanceType<M>
  }

  async delete(id: string | number): Promise<void> {
    const row = await this.model.findOrFail(id)
    await row.delete()
  }

  /** Search options for a relation-select or relation filter — SQL whereILike, never a join */
  async options(field: string, query: string, opts?: RelationLookupOptions): Promise<RelationOption[]> {
    const relation = this.relationConfig(field)
    const relatedModel = relation.model()

    // `.if()` treats a function as the condition and calls it with no
    // arguments, so a scope callback has to be applied directly.
    const builder = relatedModel.query()
    if (opts?.scope) opts.scope(builder)
    const rows = await builder
      .if(query, (inner) => inner.whereILike(relation.labelColumn, `%${query}%`))
      .orderBy(relation.labelColumn, 'asc')
      .limit(opts?.limit ?? RELATION_OPTIONS_LIMIT)

    return rows.map((row) => ({
      value: row.$primaryKeyValue,
      label: this.rowLabel(row, relation, opts?.label),
    }))
  }

  /** Resolve the label for the current value (build-time first paint) */
  async optionLabel(field: string, value: unknown): Promise<string | null> {
    const relation = this.relationConfig(field)
    const row = await relation.model().find(value as string | number)
    if (!row) return null
    return this.rowLabel(row, relation)
  }

  /**
   * One `whereIn` for every selected id. Rows the scope excludes are
   * absent from the map, and the caller drops those ids.
   */
  async optionLabels(
    field: string,
    values: string[],
    opts?: RelationLookupOptions
  ): Promise<Map<string, string> | null> {
    const labels = new Map<string, string>()
    if (values.length === 0) return labels

    const relation = this.relationConfig(field)
    const relatedModel = relation.model()
    const ids =
      (relation.keyType ?? 'integer') === 'integer' ? values.map((value) => Number(value)) : values

    const builder = relatedModel.query().whereIn(relatedModel.primaryKey, ids)
    if (opts?.scope) opts.scope(builder)
    const rows = await builder

    for (const row of rows) {
      const id = row.$primaryKeyValue
      if (id === null || id === undefined) continue
      labels.set(String(id), this.rowLabel(row, relation, opts?.label))
    }
    return labels
  }

  hasRelation(field: string): boolean {
    return Boolean(this.config.relations?.[field])
  }

  relationKeyType(field: string): 'integer' | 'string' {
    return this.config.relations?.[field]?.keyType ?? 'integer'
  }

  private rowLabel(
    row: { $primaryKeyValue?: unknown },
    relation: RelationSourceConfig,
    label?: RelationLookupOptions['label']
  ): string {
    if (label) return label(row)
    const record = row as unknown as Record<string, unknown>
    return String(record[relation.labelColumn] ?? row.$primaryKeyValue ?? '')
  }

  private relationConfig(field: string): RelationSourceConfig {
    const relation = this.config.relations?.[field]
    if (!relation) {
      throw new Error(
        `LucidSource: no relation configured for field "${field}". Add it to the source's relations config.`
      )
    }
    return relation
  }
}

function applyAggregate(
  query: { sum(column: string, alias: string): unknown; avg(column: string, alias: string): unknown; count(column: string, alias: string): unknown },
  fn: AggregateFn,
  column: string,
  alias: string
): void {
  if (fn === 'sum') query.sum(column, alias)
  else if (fn === 'avg') query.avg(column, alias)
  else query.count(column, alias)
}

/**
 * Drivers differ. Postgres returns `sum` and `avg` as numeric strings.
 * better-sqlite3 returns numbers. `Number` covers both. Null stays null
 * for sum and avg. Count of an empty set is 0.
 */
export function readAggregate(value: unknown, fn: AggregateFn): number | null {
  if (value === null || value === undefined) return fn === 'count' ? 0 : null
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) {
    throw new Error(`LucidSource: ${fn} returned ${JSON.stringify(value)}, which is not a number.`)
  }
  return numeric
}

function coerceIds(ids: string[]): Array<string | number> {
  return ids.map((id) => (/^\d+$/.test(id) ? Number(id) : id))
}

function countTotal(rows: unknown): number {
  const first = Array.isArray(rows) ? rows[0] : rows
  if (!first || typeof first !== 'object') return 0
  const record = first as { total?: unknown; $extras?: { total?: unknown } }
  return Number(record.$extras?.total ?? record.total ?? 0)
}

/**
 * One Lucid `manyToMany` relation. Every read goes through
 * `owner.related(name)`, so pivot columns land in `$extras`. The count
 * query touches only the pivot table.
 */
class LucidManyToMany<M extends LucidModel> implements ManyToManyCapability<any> {
  private relation: ManyToManyRelationContract<M, LucidModel>
  private recordTitle: string
  private searchColumns: readonly string[]
  private scope?: (query: any) => void

  constructor(
    private model: M,
    private name: string,
    options: ManyToManyOptions
  ) {
    this.relation = manyToManyRelation(model, name)
    // Pivot table and foreign keys are assigned in the relation's own boot,
    // which `related()` does lazily. Count and the unattached subquery read
    // them directly, so boot here.
    this.relation.boot()
    const pivotColumns = options.pivotColumns ?? []
    for (const key of pivotColumns) {
      if (!this.relation.pivotColumns.includes(key)) {
        throw new Error(
          `LucidSource: pivot field "${key}" is not a pivot column on relation "${name}".`
        )
      }
    }
    if (!options.recordTitle) {
      throw new Error(`LucidSource: manyToMany("${name}") requires recordTitle.`)
    }
    this.recordTitle = options.recordTitle
    this.searchColumns =
      options.searchColumns && options.searchColumns.length > 0
        ? options.searchColumns
        : [options.recordTitle]
    this.scope = options.scope
  }

  async list(ownerId: string | number, params: ListParams): Promise<Page<any>> {
    const owner = await this.model.find(ownerId)
    if (!owner) return { rows: [], total: 0, page: params.page, perPage: params.perPage }

    const query = manyClient(owner, this.name).query()
    applySearch(query, params.search, this.searchColumns)
    applyFilters(query, params.filters, params.filterQueries, params.dateRanges)
    if (params.sort) query.orderBy(params.sort.key, params.sort.dir)

    const result = await query.paginate(params.page, params.perPage)
    return { rows: result.all(), total: result.total, page: params.page, perPage: params.perPage }
  }

  async count(ownerId: string | number): Promise<number> {
    const rows = await this.model
      .query()
      .client.query()
      .from(this.relation.pivotTable)
      .where(this.relation.pivotForeignKey, ownerId)
      .count('* as total')
    return countTotal(rows)
  }

  async attached(ownerId: string | number, ids: string[]): Promise<Set<string>> {
    const found = new Set<string>()
    if (ids.length === 0) return found
    const rows = await this.model
      .query()
      .client.query()
      .from(this.relation.pivotTable)
      .where(this.relation.pivotForeignKey, ownerId)
      .whereIn(this.relation.pivotRelatedForeignKey, coerceIds(ids))
      .select(this.relation.pivotRelatedForeignKey)
    for (const row of rows) {
      const value = (row as Record<string, unknown>)[this.relation.pivotRelatedForeignKey]
      if (value !== undefined && value !== null) found.add(String(value))
    }
    return found
  }

  async present(_ownerId: string | number, ids: string[]): Promise<Set<string>> {
    const found = new Set<string>()
    if (ids.length === 0) return found
    const related = this.relation.relatedModel()
    const query = related.query().whereIn(related.primaryKey, coerceIds(ids))
    if (this.scope) this.scope(query)
    const rows = await query.select(related.primaryKey)
    for (const row of rows) {
      const id = row.$primaryKeyValue
      if (id !== null && id !== undefined) found.add(String(id))
    }
    return found
  }

  async options(
    ownerId: string | number,
    q: string,
    opts?: RelationLookupOptions
  ): Promise<RelationOption[]> {
    const related = this.relation.relatedModel()
    const subquery = this.model
      .query()
      .client.query()
      .from(this.relation.pivotTable)
      .select(this.relation.pivotRelatedForeignKey)
      .where(this.relation.pivotForeignKey, ownerId)

    const builder = related.query().whereNotIn(related.primaryKey, subquery)
    if (this.scope) this.scope(builder)
    if (opts?.scope) opts.scope(builder)
    if (q) builder.whereILike(this.recordTitle, `%${q}%`)
    const rows = await builder
      .orderBy(this.recordTitle, 'asc')
      .limit(opts?.limit ?? RELATION_OPTIONS_LIMIT)

    return rows.map((row) => ({
      value: row.$primaryKeyValue,
      label: String(
        (row as unknown as Record<string, unknown>)[this.recordTitle] ?? row.$primaryKeyValue ?? ''
      ),
    }))
  }

  async attach(
    ownerId: string | number,
    rows: Array<{ id: string; pivot?: Record<string, unknown> }>
  ): Promise<void> {
    if (rows.length === 0) return
    const owner = await this.model.findOrFail(ownerId)
    // Null prototype: the keys are caller-supplied ids, so a key of
    // "__proto__" must not hit Object.prototype.
    const payload = Object.create(null) as Record<string, Record<string, unknown>>
    for (const row of rows) payload[String(row.id)] = row.pivot ?? {}
    await manyClient(owner, this.name).attach(payload)
  }

  async detach(ownerId: string | number, ids: string[]): Promise<void> {
    if (ids.length === 0) return
    const owner = await this.model.findOrFail(ownerId)
    await manyClient(owner, this.name).detach(coerceIds(ids))
  }

  async findMany(ownerId: string | number, ids: string[]): Promise<any[]> {
    if (ids.length === 0) return []
    const owner = await this.model.find(ownerId)
    if (!owner) return []
    const related = this.relation.relatedModel()
    return manyClient(owner, this.name).query().whereIn(related.primaryKey, coerceIds(ids))
  }
}

/** `related()` is generic on the model's relation names. The name is checked at runtime. */
function manyClient(owner: LucidRow, name: string) {
  return (owner as unknown as { related(relation: string): { query(): any; attach(ids: any): Promise<void>; detach(ids: any): Promise<void> } }).related(name)
}

function manyToManyRelation<M extends LucidModel>(
  model: M,
  name: string
): ManyToManyRelationContract<M, LucidModel> {
  let relation: { type?: string }
  try {
    relation = model.$getRelation(name)
  } catch {
    throw new Error(`LucidSource: model ${model.name} has no relation "${name}".`)
  }
  if (relation.type !== 'manyToMany') {
    throw new Error(
      `LucidSource: relation "${name}" on ${model.name} is ${relation.type ?? 'unknown'}, not manyToMany.`
    )
  }
  return relation as ManyToManyRelationContract<M, LucidModel>
}
