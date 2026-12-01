import type { ActionDef } from './actions.ts'
import type { AuthorizeHook } from './authorization.ts'
import { assertIconName, type ColumnDef, type IconName } from './columns.ts'
import { assertResourceGroups, type GroupDef } from './groups.ts'
import type { DataSource, FilterValue, QueryOf } from './data_source/types.ts'
import {
  assertResourceFilters,
  filter as filterFactories,
  stampRelationFilters,
  type BaseFilter,
  type FilterBuilder,
} from './filters.ts'
import type { FormDef } from './fields.ts'
import type { RelationDef } from './relations.ts'
import type { IntrospectableValidator } from './schema/hints.ts'
import { assertColumnSummaries } from './summaries.ts'
import { MAX_PER_PAGE } from './pagination.ts'
import { normalizeTransformer, type SerializeFn, type TransformerInput } from './transformer.ts'
import { normalizeValidator } from './validator.ts'

/** Copy for the unfiltered empty table. Filtered tables keep the generic heading. */
export interface EmptyStateConfig {
  heading?: string
  description?: string
  icon?: IconName
}

export interface NavConfig {
  /** Menu label; defaults to the humanized resource name, or the page title */
  label?: string
  /** Collapasible-group heading the item sits under */
  group?: string
  /** Menu position; defaults to registration order */
  sort?: number
  /** Server-computed badge (e.g. a pending count), resolved per render */
  badge?: () => Promise<string | number | null> | string | number | null
  hidden?: boolean
  /**
   * Reserved for nav icons (#20). Accepted on the config and not rendered yet.
   */
  icon?: IconName
}

export interface ResourceConfig<T, S extends DataSource<T> = DataSource<T>> {
  /** URL slug and registry key, e.g. "posts" */
  name: string
  /** Lucid or API backed — the resource never knows the difference */
  source: S
  /**
   * `NoInfer` so the row type is taken from `source`, not from this callback.
   * An inline `(row) =>` is then exactly the source row. Do not pass a row
   * type argument to `defineResource`.
   */
  transformer: TransformerInput<NoInfer<T>>
  /** VineJS compiled validator — the single source of truth for validation */
  validator: IntrospectableValidator
  form: () => FormDef[]
  table?: () => ColumnDef[]
  /**
   * Index-table groups. Relation managers and embedded tables leave them
   * out. `group('status').label('Status').titleFrom(row => string)`.
   */
  groups?: () => GroupDef[]
  /**
   * Unfiltered empty-table copy. Relation tables use the child resource's
   * config. Heading and description must be non-empty when set. `icon` is
   * checked with the same Lucide list as `column().icon()`.
   */
  emptyState?: EmptyStateConfig
  /**
   * `filter` is a builder whose `.query()` callback is `QueryOf<S>`.
   * Name the parameter `filter` so it shadows the `unknown` export.
   * `.optionsQuery()` is the related model's query and is not this `Q`.
   * A `.query()` type argument that is not `QueryOf<S>` is a type error.
   * Do not pass a row type argument. The row comes from `source`.
   */
  filters?: (
    filter: FilterBuilder<NoInfer<QueryOf<S>>>
  ) => Array<BaseFilter<FilterValue, QueryOf<S>, any>>
  actions?: () => ActionDef<NoInfer<T>>[]
  /** Child resources managed from this resource's edit and view pages */
  relations?: () => RelationDef[]
  nav?: NavConfig
  /** Authorization seam — e.g. `bouncerPolicy(PostPolicy)`. Absent = allow all. */
  authorize?: AuthorizeHook
  /** Which record property is the identifier. Defaults to "id". */
  idKey?: string
  /**
   * Footer page-size choices, strictly ascending integers from 1 to 100.
   * Omitted means today's path: any integer up to 100, default 15.
   * Not inside `table` — that callback is columns only.
   */
  perPageOptions?: number[]
  /**
   * Size used when `perPage` is missing or rejected. With `perPageOptions`,
   * it must be one of them (otherwise the first option). Without options,
   * it must be an integer from 1 to 100 and only changes the server fallback.
   */
  defaultPerPage?: number
}

export interface ResourceDefinition<T = Record<string, unknown>> {
  kind: 'resource'
  name: string
  source: DataSource<T>
  serialize: SerializeFn<T>
  validator: IntrospectableValidator
  form: () => FormDef[]
  table?: () => ColumnDef[]
  groups?: () => GroupDef[]
  emptyState?: EmptyStateConfig
  filters?: () => Array<BaseFilter<any, any, any>>
  actions?: () => ActionDef<T>[]
  /** Child resources managed from this resource's edit and view pages */
  relations?: () => RelationDef[]
  nav?: NavConfig
  authorize?: AuthorizeHook
  idKey: string
  /**
   * Copy of `perPageOptions` after the boot check. Absent when the resource
   * did not declare options. The table payload echoes this list.
   */
  perPageOptions?: number[]
  /**
   * Resolved default. The first option when options are declared and
   * `defaultPerPage` was omitted. The explicit value when only a default
   * was set. Absent on the unconfigured path (server fallback 15).
   */
  defaultPerPage?: number
  /** Set by `DashkitRegistry.register`. Sort fallback for the merged nav. */
  registrationIndex: number
}

function assertRelations(
  name: string,
  source: DataSource<any>,
  build: (() => RelationDef[]) | undefined
): void {
  const defs = build?.() ?? []
  const seen = new Set<string>()
  for (const def of defs) {
    if (seen.has(def.name)) {
      throw new Error(`defineResource("${name}"): duplicate relation "${def.name}".`)
    }
    seen.add(def.name)
    if (def.kind !== 'belongsToMany') continue
    if (typeof source.manyToMany !== 'function') {
      throw new Error(
        `defineResource("${name}"): belongsToMany("${def.name}") requires a source with manyToMany(). ApiSource supports HasMany only.`
      )
    }
    source.manyToMany(def.name, {
      pivotColumns: def.pivotKeys,
      recordTitle: def.recordTitle,
    })
  }
}

function assertEmptyState(name: string, emptyState: EmptyStateConfig | undefined): void {
  if (!emptyState) return
  assertEmptyStateCopy(name, 'heading', emptyState.heading)
  assertEmptyStateCopy(name, 'description', emptyState.description)
  if (emptyState.icon !== undefined) {
    assertIconName(emptyState.icon, `defineResource("${name}").emptyState`)
  }
}

function validPerPageNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_PER_PAGE
}

function assertPerPage(
  name: string,
  options: number[] | undefined,
  defaultPerPage: number | undefined
): { perPageOptions?: number[]; defaultPerPage?: number } {
  if (options === undefined && defaultPerPage === undefined) return {}

  if (options === undefined) {
    if (!validPerPageNumber(defaultPerPage)) {
      throw new Error(
        `defineResource("${name}"): defaultPerPage must be an integer from 1 to 100.`
      )
    }
    return { defaultPerPage }
  }

  if (!Array.isArray(options) || options.length === 0) {
    throw new Error(`defineResource("${name}"): perPageOptions cannot be empty.`)
  }

  for (let index = 0; index < options.length; index++) {
    const value = options[index]
    const previous = options[index - 1]
    const ascending = previous === undefined || value > previous
    if (!validPerPageNumber(value) || !ascending) {
      throw new Error(
        `defineResource("${name}"): perPageOptions must be strictly ascending integers from 1 to 100.`
      )
    }
  }

  if (defaultPerPage === undefined) {
    return { perPageOptions: options.slice(), defaultPerPage: options[0] }
  }
  if (!options.includes(defaultPerPage)) {
    throw new Error(
      `defineResource("${name}"): defaultPerPage ${String(defaultPerPage)} is not in perPageOptions.`
    )
  }
  return { perPageOptions: options.slice(), defaultPerPage }
}

function assertEmptyStateCopy(
  name: string,
  field: 'heading' | 'description',
  value: string | undefined
): void {
  if (value === undefined) return
  if (value.trim() !== '') return
  throw new Error(`defineResource("${name}"): emptyState.${field} cannot be empty.`)
}

/** Row type of a source, read from `list()`. Not `any`. */
type RowOf<S> = S extends { list(...args: never): Promise<{ rows: (infer R)[] }> } ? R : never

export function defineResource<S extends DataSource<any, any>>(
  config: ResourceConfig<RowOf<S>, S>
): ResourceDefinition<RowOf<S>>
export function defineResource<T>(config: ResourceConfig<T, DataSource<T>>): ResourceDefinition<T>
export function defineResource<T, S extends DataSource<T>>(
  config: ResourceConfig<T, S>
): ResourceDefinition<T> {
  assertEmptyState(config.name, config.emptyState)

  // `filters()` builds new definitions on every read. Stamp the relation
  // key type each time, and validate once up front. A throw leaves every
  // filter as the failing call left it — defineResource does not rewrite them.
  const buildFilters = config.filters
  const filters = buildFilters
    ? () =>
        stampRelationFilters(
          buildFilters(filterFactories),
          config.source
        ) as Array<BaseFilter<any, any, any>>
    : undefined
  assertResourceFilters(filters?.() ?? [], config.source)
  assertRelations(config.name, config.source, config.relations)
  const columns = config.table?.() ?? []
  assertColumnSummaries(config.name, columns, config.source.columnName?.bind(config.source))
  assertResourceGroups(config.name, columns, config.groups?.(), {
    columnName: config.source.columnName?.bind(config.source),
    assertGroup: config.source.assertGroup?.bind(config.source),
  })
  const perPage = assertPerPage(config.name, config.perPageOptions, config.defaultPerPage)

  return {
    kind: 'resource',
    name: config.name,
    source: config.source,
    serialize: normalizeTransformer(config.transformer),
    validator: normalizeValidator(config.validator),
    form: config.form,
    table: config.table,
    groups: config.groups,
    emptyState: config.emptyState,
    filters,
    actions: config.actions,
    relations: config.relations,
    nav: config.nav,
    authorize: config.authorize,
    idKey: config.idKey ?? 'id',
    ...perPage,
    registrationIndex: 0,
  }
}
