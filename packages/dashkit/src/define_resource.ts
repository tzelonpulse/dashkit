import type { FormDef } from './fields.ts'
import type { IntrospectableValidator } from './schema/hints.ts'
import { normalizeTransformer, type SerializeFn, type TransformerInput } from './transformer.ts'

export interface ResourceConfig<T> {
  /** URL slug and registry key, e.g. "posts" */
  name: string
  transformer: TransformerInput<T>
  /** VineJS compiled validator — the single source of truth for validation */
  validator: IntrospectableValidator
  form: () => FormDef[]
  /** Which record property is the identifier. Defaults to "id". */
  idKey?: string
}

export interface ResourceDefinition<T = Record<string, unknown>> {
  name: string
  serialize: SerializeFn<T>
  validator: IntrospectableValidator
  form: () => FormDef[]
  idKey: string
}

export function defineResource<T = Record<string, unknown>>(
  config: ResourceConfig<T>
): ResourceDefinition<T> {
  return {
    name: config.name,
    serialize: normalizeTransformer(config.transformer),
    validator: config.validator,
    form: config.form,
    idKey: config.idKey ?? 'id',
  }
}
