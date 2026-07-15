import type { DataSource } from '../data_source/types.ts'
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

interface BuildContext {
  scope: Record<string, unknown>
  get: GetFn
  hints: Record<string, FieldHints>
  reloadOn: string[]
  source: DataSource<any>
  /** e.g. "/admin/posts" */
  base: string
}

export async function buildForm<T>(
  resource: ResourceDefinition<T>,
  options: BuildFormOptions<T>
): Promise<FormSchema> {
  const { operation, record, input, prefix } = options

  const values = record ? resource.serialize(record) : {}
  const scope: Record<string, unknown> = { ...values, ...(input ?? {}) }
  const base = `${trimTrailingSlash(prefix)}/${resource.name}`

  const context: BuildContext = {
    scope,
    get: (key) => scope[key],
    hints: deriveHints(resource.validator),
    reloadOn: [],
    source: resource.source,
    base,
  }

  const layout: SchemaNode[] = []
  for (const def of resource.form()) {
    layout.push(await buildNode(def, context))
  }

  const recordId = record
    ? ((record as Record<string, unknown>)[resource.idKey] as string | number)
    : null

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
      reloadOn: context.reloadOn,
      abilities: { update: true },
    },
  }
}

async function buildNode(def: FormDef, context: BuildContext): Promise<SchemaNode> {
  if (def instanceof FieldDef) {
    return buildFieldNode(def, context)
  }

  const children: SchemaNode[] = []
  for (const child of def.children) {
    children.push(await buildNode(child, context))
  }

  return {
    type: 'section',
    key: def.key,
    label: def.label,
    ...(def.columns !== undefined && { columns: def.columns }),
    children,
  }
}

async function buildFieldNode(def: FieldDef, context: BuildContext): Promise<FieldNode> {
  const { scope, get, hints, reloadOn, source, base } = context

  if (def.isReactive) {
    reloadOn.push(def.key)
  }

  const value = scope[def.key] ?? null

  const node = {
    type: def.type,
    key: def.key,
    label: def.labelText ?? humanize(def.key),
    ...(def.spanValue !== undefined && { span: def.spanValue }),
    ...(def.optionsList !== undefined && { options: def.optionsList }),
    value,
    ...(def.type === 'relation-select' && {
      valueLabel:
        value !== null && source.optionLabel ? await source.optionLabel(def.key, value) : null,
      multiple: false,
      searchable: def.isSearchable,
      source: {
        endpoint: `${base}/rel/${def.key}`,
        minChars: def.minCharsValue,
        debounceMs: def.debounceMsValue,
      },
    }),
    visible: def.visiblePredicate ? Boolean(def.visiblePredicate(get)) : true,
    reactive: def.isReactive,
    ...(hints[def.key] !== undefined && { validation: hints[def.key] }),
  }

  return node as FieldNode
}

function trimTrailingSlash(prefix: string): string {
  return prefix.endsWith('/') ? prefix.slice(0, -1) : prefix
}
