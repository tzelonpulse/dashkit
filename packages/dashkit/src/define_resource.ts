import type { ActionDef } from './actions.ts'
import type { ColumnDef } from './columns.ts'
import type { DataSource } from './data_source/types.ts'
import type { FormDef } from './fields.ts'
import type { IntrospectableValidator } from './schema/hints.ts'
import { normalizeTransformer, type SerializeFn, type TransformerInput } from './transformer.ts'
import { normalizeValidator } from './validator.ts'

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
  actions?: () => ActionDef<T>[]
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
  actions?: () => ActionDef<T>[]
  idKey: string
}

export function defineResource<T = Record<string, unknown>>(
  config: ResourceConfig<T>
): ResourceDefinition<T> {
  return {
    name: config.name,
    source: config.source,
    serialize: normalizeTransformer(config.transformer),
    validator: normalizeValidator(config.validator),
    form: config.form,
    table: config.table,
    actions: config.actions,
    idKey: config.idKey ?? 'id',
  }
}
