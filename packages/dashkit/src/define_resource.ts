import type { ActionDef } from './actions.ts'
import type { AuthorizeHook } from './authorization.ts'
import type { ColumnDef } from './columns.ts'
import type { DataSource } from './data_source/types.ts'
import { assertResourceFilters, stampRelationFilters, type FilterDef } from './filters.ts'
import type { FormDef } from './fields.ts'
import type { RelationDef } from './relations.ts'
import type { IntrospectableValidator } from './schema/hints.ts'
import { normalizeTransformer, type SerializeFn, type TransformerInput } from './transformer.ts'
import { normalizeValidator } from './validator.ts'

export interface NavConfig {
  /** Menu label; defaults to the humanized resource name */
  label?: string
  /** Collapasible-group heading the item sits under */
  group?: string
  /** Menu position; defaults to registration order */
  sort?: number
  /** Server-computed badge (e.g. a pending count), resolved per render */
  badge?: () => Promise<string | number | null> | string | number | null
  hidden?: boolean
}

export interface ResourceConfig<T> {
  /** URL slug and registry key, e.g. "posts" */
  name: string
  /** Lucid or API backed — the resource never knows the difference */
  source: DataSource<T>
  transformer: TransformerInput<T>
  /** VineJS compiled validator — the single source of truth for validation */
  validator: IntrospectableValidator
  form: () => FormDef[]
  table?: () => ColumnDef[]
  filters?: () => FilterDef[]
  actions?: () => ActionDef<T>[]
  /** Child resources managed from this resource's edit and view pages */
  relations?: () => RelationDef[]
  nav?: NavConfig
  /** Authorization seam — e.g. `bouncerPolicy(PostPolicy)`. Absent = allow all. */
  authorize?: AuthorizeHook
  /** Which record property is the identifier. Defaults to "id". */
  idKey?: string
}

export interface ResourceDefinition<T = Record<string, unknown>> {
  name: string
  source: DataSource<T>
  serialize: SerializeFn<T>
  validator: IntrospectableValidator
  form: () => FormDef[]
  table?: () => ColumnDef[]
  filters?: () => FilterDef[]
  actions?: () => ActionDef<T>[]
  /** Child resources managed from this resource's edit and view pages */
  relations?: () => RelationDef[]
  nav?: NavConfig
  authorize?: AuthorizeHook
  idKey: string
}

export function defineResource<T = Record<string, unknown>>(
  config: ResourceConfig<T>
): ResourceDefinition<T> {
  // `filters()` builds new definitions on every read. Stamp the relation
  // key type each time, and validate once up front. A throw leaves every
  // filter as the failing call left it — defineResource does not rewrite them.
  const buildFilters = config.filters
  const filters = buildFilters
    ? () => stampRelationFilters(buildFilters(), config.source)
    : undefined
  assertResourceFilters(filters?.() ?? [], config.source)

  return {
    name: config.name,
    source: config.source,
    serialize: normalizeTransformer(config.transformer),
    validator: normalizeValidator(config.validator),
    form: config.form,
    table: config.table,
    filters,
    actions: config.actions,
    relations: config.relations,
    nav: config.nav,
    authorize: config.authorize,
    idKey: config.idKey ?? 'id',
  }
}
