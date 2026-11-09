import type { HttpContext } from '@adonisjs/core/http'
import type { ActionDef } from '../actions.ts'
import type { AccessFn, CanFn } from '../authorization.ts'
import type { DataSource } from '../data_source/types.ts'
import type { ResourceDefinition } from '../define_resource.ts'
import {
  FieldDef,
  RepeaterDef,
  humanize,
  type FieldsetDef,
  type FormDef,
  type GetFn,
  type GridDef,
  type SectionDef,
  type TabDef,
  type TabsDef,
} from '../fields.ts'
import { resolveFileUrl } from '../files.ts'
import { resolveActionAccess } from './action_access.ts'
import {
  deriveHints,
  deriveItemHints,
  type FieldHints,
  type IntrospectableValidator,
} from './hints.ts'
import { resourceLabels } from './resource_labels.ts'
import { createTabsKeyState, prepareFormDefs, takeTabsKey, type TabsKeyState } from './form_keys.ts'
import type {
  ActionSpec,
  ConfirmSpec,
  FieldNode,
  FormSchema,
  Operation,
  RepeaterNode,
  SchemaNode,
  TabNode,
} from './types.ts'

export interface BuildFormOptions<T> {
  operation: Operation
  /** The source row (Lucid model, API object, …) for edit/view */
  record?: T | null
  /** Current client form state, present on reactive round-trips */
  input?: Record<string, unknown> | null
  /** URL prefix the dashkit routes are mounted under, e.g. "/admin" */
  prefix: string
  /** Ability check for meta.abilities + action filtering. Absent = allow all. */
  can?: CanFn
  /**
   * Same check as `can`, with the denial message. Handlers pass `accessFor`
   * so a tooltip can show the policy reason. Absent = derive a message-free
   * result from `can` (unit tests that only pass a boolean check).
   */
  access?: AccessFn
  /** Passed into `.visible()` / `.hidden()`. Handlers always set this. */
  http?: HttpContext
  /** Field keys left out of the layout (a relation manager hides the owner key) */
  omitKeys?: string[]
  /** Overrides the save target — nested relation create/update URLs */
  submit?: { method: 'post' | 'put'; url: string }
  /** Link back to the owner page */
  back?: { url: string; label: string }
}

interface BuildContext {
  scope: Record<string, unknown>
  get: GetFn
  hints: Record<string, FieldHints>
  reloadOn: string[]
  source: DataSource<any>
  /** e.g. "/admin/posts" */
  base: string
  /** e.g. "/admin" — for resource-agnostic urls (uploads, files) */
  prefix: string
  /** Needed by repeaters to derive template hints from the array items schema */
  validator?: IntrospectableValidator
  omitKeys: Set<string>
  /** View page. `.state()` and view-only entries run only here. */
  view: boolean
  /** Raw source row. Lucid model or API object. */
  record: unknown
  /** Shared with repeater templates via the spread below. One counter per build. */
  tabsKeys: TabsKeyState
}

export async function buildForm<T>(
  resource: ResourceDefinition<T>,
  options: BuildFormOptions<T>
): Promise<FormSchema> {
  const { operation, record, input, prefix } = options
  const can: CanFn = options.can ?? (() => true)
  const access: AccessFn =
    options.access ??
    (async (ability, record) => ({ allowed: Boolean(await can(ability, record)) }))

  const values = record ? resource.serialize(record) : {}
  const scope: Record<string, unknown> = { ...values, ...input }
  const base = `${trimTrailingSlash(prefix)}/${resource.name}`

  const context: BuildContext = {
    scope,
    get: (key) => scope[key],
    hints: deriveHints(resource.validator),
    reloadOn: [],
    source: resource.source,
    base,
    prefix: trimTrailingSlash(prefix),
    validator: resource.validator,
    omitKeys: new Set(options.omitKeys ?? []),
    view: operation === 'view',
    record: record ?? null,
    tabsKeys: createTabsKeyState(),
  }

  const defs = resource.form()
  prepareFormDefs(defs)

  const layout: SchemaNode[] = []
  for (const def of defs) {
    const node = await buildNode(def, context)
    if (node) layout.push(node)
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
        options.submit ??
        (operation === 'create'
          ? { method: 'post', url: base }
          : { method: 'put', url: `${base}/${recordId}` }),
      reloadOn: context.reloadOn,
      // record-level abilities are only meaningful with a record in scope;
      // the create page's submit is gated by the handler's 'create' check
      abilities: record
        ? { update: await can('update', record), delete: await can('delete', record) }
        : { update: true, delete: false },
      ...(record
        ? await buildActionSpecs(
            resource,
            record,
            base,
            context.prefix,
            resource.source,
            can,
            access,
            options.http
          )
        : { actions: [] }),
      ...(options.back && { back: options.back }),
    },
  }
}

/**
 * ActionSpecs for a record in scope: confirm passes through; a modal form is
 * built like any schema — fill() supplies values, the action's own VineJS
 * validator supplies hints.
 */
export async function buildActionSpecs<T>(
  resource: ResourceDefinition<T>,
  record: T,
  base: string,
  prefix: string,
  source: DataSource<T>,
  can: CanFn,
  access: AccessFn,
  http?: HttpContext
): Promise<{ actions: ActionSpec[]; disabledActions?: Record<string, string> }> {
  const specs: ActionSpec[] = []
  const disabledActions: Record<string, string> = {}
  const gate = { http, can, access }

  for (const def of resource.actions?.() ?? []) {
    // bulk actions operate on a selection — they belong to the table, not
    // a single record's header. They stay hidden-only in this slice.
    if (def.isBulk) continue
    const decision = await resolveActionAccess(def, record, gate)
    if (decision.state === 'hidden') continue
    // A disabled action still needs a button spec. It does not need the
    // modal, the confirm copy, or fill() — the user cannot run it.
    if (decision.state === 'disabled') {
      specs.push(bareActionSpec(def, base))
      disabledActions[def.name] = decision.message
      continue
    }
    specs.push(await buildActionSpec(def, base, prefix, { record, source, resource }))
  }

  return {
    actions: specs,
    ...(Object.keys(disabledActions).length > 0 ? { disabledActions } : {}),
  }
}

/** Name, label, color, and url. No confirm, form, or fill values. */
function bareActionSpec<T>(def: ActionDef<T>, base: string): ActionSpec {
  return {
    name: def.name,
    label: def.labelText ?? humanize(def.name),
    color: def.colorValue,
    url: `${base}/actions/${def.name}`,
  }
}

interface ActionSpecBinding<T> {
  record?: T
  source?: DataSource<T>
  /** Present so prebuilt confirm copy can use the resource labels. */
  resource?: { name: string; nav?: { label?: string } }
}

/**
 * Defaults are functions of the labels because an ActionDef does not know
 * its resource. A `.confirm()` override merges in, so a body-only call
 * keeps the heading.
 */
function resolveActionConfirm<T>(
  def: ActionDef<T>,
  resource: { name: string; nav?: { label?: string } } | undefined
): ConfirmSpec | undefined {
  if (def.defaultConfirm) {
    if (!resource) {
      throw new Error(`Cannot resolve confirm copy for action "${def.name}" without a resource`)
    }
    return { ...def.defaultConfirm(resourceLabels(resource)), ...def.confirmOverride }
  }
  const override = def.confirmOverride
  if (!override) return undefined
  if (!override.heading) {
    throw new Error(`Action "${def.name}" .confirm() needs a heading`)
  }
  return { ...override, heading: override.heading }
}

export async function buildActionSpec<T>(
  def: ActionDef<T>,
  base: string,
  prefix: string,
  binding?: ActionSpecBinding<T>
): Promise<ActionSpec> {
  const spec = bareActionSpec(def, base)
  const confirm = resolveActionConfirm(def, binding?.resource)
  if (confirm) spec.confirm = confirm

  if (def.formDefs && binding?.record && binding.source) {
    spec.form = await buildActionForm(def, binding.record, binding.source, base, prefix)
  }

  return spec
}

/**
 * Modal nodes for one record. The record page and
 * `GET …/actions/:name/form` both call this, so fill(), hints, and
 * relation first-paint labels cannot drift apart.
 */
export async function buildActionForm<T>(
  def: ActionDef<T>,
  record: T,
  source: DataSource<T>,
  base: string,
  prefix: string
): Promise<SchemaNode[]> {
  const scope = def.fillFn ? def.fillFn({ record }) : {}
  const context: BuildContext = {
    scope,
    get: (key) => scope[key],
    hints: def.validatorRef ? deriveHints(def.validatorRef) : {},
    reloadOn: [],
    source,
    base,
    prefix,
    omitKeys: new Set(),
    view: false,
    record: null,
    tabsKeys: createTabsKeyState(),
  }

  const defs = def.formDefs ?? []
  prepareFormDefs(defs)

  const form: SchemaNode[] = []
  for (const fieldDef of defs) {
    const node = await buildNode(fieldDef, context)
    if (node) form.push(node)
  }
  return form
}

async function buildNode(def: FormDef, context: BuildContext): Promise<SchemaNode | null> {
  if (def instanceof FieldDef) {
    if (context.omitKeys.has(def.key)) return null
    if (def.viewOnly && !context.view) return null
    return buildFieldNode(def, context)
  }

  if (def instanceof RepeaterDef) return buildRepeaterNode(def, context)
  return buildLayout(def, context)
}

async function buildLayout(
  def: SectionDef | TabsDef | GridDef | FieldsetDef,
  context: BuildContext
): Promise<SchemaNode | null> {
  switch (def.kind) {
    case 'section':
      return buildSection(def, context)
    case 'tabs':
      return buildTabs(def, context)
    case 'grid':
      return buildGrid(def, context)
    case 'fieldset':
      return buildFieldset(def, context)
    default: {
      const unexpected: never = def
      throw new Error(`Unknown layout kind "${(unexpected as { kind: string }).kind}"`)
    }
  }
}

async function buildChildren(defs: FormDef[], context: BuildContext): Promise<SchemaNode[]> {
  const children: SchemaNode[] = []
  for (const def of defs) {
    const node = await buildNode(def, context)
    if (node) children.push(node)
  }
  return children
}

async function buildSection(def: SectionDef, context: BuildContext): Promise<SchemaNode | null> {
  const children = await buildChildren(def.children, context)
  if (children.length === 0) return null
  return {
    type: 'section',
    key: def.key,
    label: def.label,
    ...(def.columns !== undefined && { columns: def.columns }),
    children,
  }
}

async function buildTabs(def: TabsDef, context: BuildContext): Promise<SchemaNode | null> {
  const key = takeTabsKey(def, context.tabsKeys)
  const children: TabNode[] = []
  for (const child of def.children) {
    const node = await buildTab(child, context)
    if (node) children.push(node)
  }
  if (children.length === 0) return null
  return { type: 'tabs', key, children }
}

async function buildTab(def: TabDef, context: BuildContext): Promise<TabNode | null> {
  const children = await buildChildren(def.children, context)
  if (children.length === 0) return null
  return {
    type: 'tab',
    key: def.key,
    label: def.label,
    ...(def.icon !== undefined && { icon: def.icon }),
    ...(def.badge !== undefined && { badge: def.badge }),
    children,
  }
}

async function buildGrid(def: GridDef, context: BuildContext): Promise<SchemaNode | null> {
  const children = await buildChildren(def.children, context)
  if (children.length === 0) return null
  return { type: 'grid', key: def.key, columns: def.columns, children }
}

async function buildFieldset(def: FieldsetDef, context: BuildContext): Promise<SchemaNode | null> {
  const children = await buildChildren(def.children, context)
  if (children.length === 0) return null
  return {
    type: 'fieldset',
    key: def.key,
    label: def.label,
    ...(def.columns !== undefined && { columns: def.columns }),
    children,
  }
}

async function buildRepeaterNode(def: RepeaterDef, context: BuildContext): Promise<RepeaterNode> {
  // The template is the schema for ONE row: relative keys, no values.
  // Hints come from the validator's array items schema (§10.6).
  const emptyScope: Record<string, unknown> = {}
  const templateContext: BuildContext = {
    ...context,
    scope: emptyScope,
    get: (key) => emptyScope[key],
    hints: context.validator ? deriveItemHints(context.validator, def.key) : {},
    omitKeys: context.omitKeys,
    record: null,
  }

  const template = await buildChildren(def.children, templateContext)

  return {
    type: 'repeater',
    key: def.key,
    label: def.labelText ?? humanize(def.key),
    min: def.minValue,
    ...(def.maxValue !== undefined && { max: def.maxValue }),
    reorderable: def.isReorderable,
    ...(def.itemLabelSpec && { itemLabel: def.itemLabelSpec }),
    template,
    value: (context.scope[def.key] as Array<Record<string, unknown>>) ?? [],
    visible: true,
    reactive: false,
  }
}

function booleanNodeFields(def: FieldDef): Record<string, unknown> {
  if (def.type !== 'checkbox' && def.type !== 'toggle') return {}
  return {
    ...(def.isNullable ? { nullable: true } : {}),
    ...(def.trueLabelText !== undefined ? { trueLabel: def.trueLabelText } : {}),
    ...(def.falseLabelText !== undefined ? { falseLabel: def.falseLabelText } : {}),
    ...(def.nullLabelText !== undefined ? { nullLabel: def.nullLabelText } : {}),
    ...(def.booleanColors ? { colors: def.booleanColors } : {}),
  }
}

function customNodeFields(def: FieldDef): Record<string, unknown> {
  if (def.type !== 'custom') return {}
  return { component: def.componentName ?? def.key, props: def.customProps ?? {} }
}

function fieldValue(def: FieldDef, context: BuildContext): unknown {
  const serialized = context.scope[def.key] ?? null
  if (!context.view || !def.stateFn || context.record == null) return serialized
  return def.stateFn(context.record)
}

async function buildFieldNode(def: FieldDef, context: BuildContext): Promise<FieldNode> {
  const { get, hints, reloadOn, source, base } = context

  if (def.isReactive) {
    reloadOn.push(def.key)
  }

  const value = fieldValue(def, context)

  const node = {
    type: def.type,
    key: def.key,
    label: def.labelText ?? humanize(def.key),
    ...(def.spanValue !== undefined && { span: def.spanValue }),
    ...(def.optionsList !== undefined && { options: def.optionsList }),
    ...booleanNodeFields(def),
    ...customNodeFields(def),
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
    ...(def.type === 'file' && {
      valuePreviewUrl: resolveFileUrl(context.prefix, value),
      ...(def.acceptList !== undefined && { accept: def.acceptList }),
      ...(def.maxSizeKbValue !== undefined && { maxSizeKb: def.maxSizeKbValue }),
      upload: { endpoint: `${context.prefix}/uploads` },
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
