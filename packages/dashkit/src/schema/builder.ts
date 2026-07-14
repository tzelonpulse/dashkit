import type { ResourceDefinition } from '../define_resource.ts'
import { FieldDef, humanize, type FormDef, type GetFn } from '../fields.ts'
import { deriveHints, type FieldHints } from './hints.ts'
import type { FieldNode, FormSchema, Operation, SchemaNode } from './types.ts'

export interface BuildFormOptions<T> {
  operation: Operation
  /** The source row (Lucid model, API object, …) for edit/view */
  record?: T | null
  /** Current client form state, present on reactive round-trips */
  input?: Record<string, unknown> | null
  /** URL prefix the dashkit routes are mounted under, e.g. "/admin" */
  prefix: string
}

export function buildForm<T>(
  resource: ResourceDefinition<T>,
  options: BuildFormOptions<T>
): FormSchema {
  const { operation, record, input, prefix } = options

  const values = record ? resource.serialize(record) : {}
  const scope: Record<string, unknown> = { ...values, ...(input ?? {}) }
  const get: GetFn = (key) => scope[key]
  const hints = deriveHints(resource.validator)

  const reloadOn: string[] = []
  const layout = resource.form().map((def) => buildNode(def, scope, get, hints, reloadOn))

  const recordId = record ? ((record as Record<string, unknown>)[resource.idKey] as string | number) : null
  const base = `${trimTrailingSlash(prefix)}/${resource.name}`

  return {
    resource: resource.name,
    operation,
    record: recordId === null ? null : { id: recordId },
    layout,
    meta: {
      submit:
        operation === 'create'
          ? { method: 'post', url: base }
          : { method: 'put', url: `${base}/${recordId}` },
      reloadOn,
      abilities: { update: true },
    },
  }
}

function buildNode(
  def: FormDef,
  scope: Record<string, unknown>,
  get: GetFn,
  hints: Record<string, FieldHints>,
  reloadOn: string[]
): SchemaNode {
  if (def instanceof FieldDef) {
    return buildFieldNode(def, scope, get, hints, reloadOn)
  }

  return {
    type: 'section',
    key: def.key,
    label: def.label,
    ...(def.columns !== undefined && { columns: def.columns }),
    children: def.children.map((child) => buildNode(child, scope, get, hints, reloadOn)),
  }
}

function buildFieldNode(
  def: FieldDef,
  scope: Record<string, unknown>,
  get: GetFn,
  hints: Record<string, FieldHints>,
  reloadOn: string[]
): FieldNode {
  if (def.isReactive) {
    reloadOn.push(def.key)
  }

  const node = {
    type: def.type,
    key: def.key,
    label: def.labelText ?? humanize(def.key),
    ...(def.spanValue !== undefined && { span: def.spanValue }),
    ...(def.optionsList !== undefined && { options: def.optionsList }),
    value: scope[def.key] ?? null,
    visible: def.visiblePredicate ? Boolean(def.visiblePredicate(get)) : true,
    reactive: def.isReactive,
    ...(hints[def.key] !== undefined && { validation: hints[def.key] }),
  }

  return node as FieldNode
}

function trimTrailingSlash(prefix: string): string {
  return prefix.endsWith('/') ? prefix.slice(0, -1) : prefix
}
