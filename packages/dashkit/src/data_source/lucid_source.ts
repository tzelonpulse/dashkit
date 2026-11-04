import type { LucidModel, LucidRow, ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import { DateTime } from 'luxon'
import {
  RELATION_OPTIONS_LIMIT,
  type DataSource,
  type FilterValue,
  type ListParams,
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
function applyFilters(
  query: ModelQueryBuilderContract<LucidModel>,
  filters: Record<string, unknown> | undefined,
  filterQueries: ListParams['filterQueries']
) {
  if (!filters) return

  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value) && value.length === 0) continue

    const callback = filterQueries?.[key]
    if (callback) {
      query.where((sub) => {
        callback(sub, value as FilterValue)
      })
      continue
    }

    if (Array.isArray(value)) {
      query.whereIn(key, value as string[])
      continue
    }
    if (typeof value === 'object') {
      throw new Error(
        `LucidSource: filter "${key}" has an object value and no .query(). Form filters need a callback.`
      )
    }
    query.where(key, value as string | number | boolean)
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

  constructor(
    private model: M,
    private config: LucidSourceConfig = {}
  ) {}

  async list(params: ListParams): Promise<Page<InstanceType<M>>> {
    const { page, perPage, sort, filters, search } = params
    const query = this.model.query()

    const searchable = this.config.searchable
    if (search && searchable?.length) {
      query.where((builder) => {
        for (const column of searchable) {
          builder.orWhereILike(column, `%${search}%`)
        }
      })
    }

    applyFilters(query, filters, params.filterQueries)

    if (sort) {
      query.orderBy(sort.key, sort.dir)
    }

    const result = await query.paginate(page, perPage)

    return {
      rows: result.all() as InstanceType<M>[],
      total: result.total,
      page,
      perPage,
    }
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
