import type { TableSchema } from '../schema/table_types.ts'
import type { FormSchema } from '../schema/types.ts'
import { fail } from './fail.ts'
import { rowById, rowIds } from './rows.ts'

export type ActionSchema = TableSchema | FormSchema

interface ActionView {
  /** "row 7" or "the form" */
  label: string
  catalog: string[]
  allowed: string[]
  disabled: Record<string, string>
}

export function assertActionAvailable(
  schema: ActionSchema,
  name: string,
  recordId?: string | number
): void {
  if (isTable(schema) && recordId === undefined) {
    availableBulk(schema, name)
    return
  }
  const state = view(schema, recordId)
  const reason = state.disabled[name]
  if (reason !== undefined) {
    fail(`action "${name}" is disabled on ${state.label}: ${reason}`, name, state.disabled)
  }
  if (!state.catalog.includes(name) || !state.allowed.includes(name)) {
    fail(
      `action "${name}" is not available on ${state.label} (actions: ${state.allowed.join(', ')})`,
      name,
      state.allowed
    )
  }
}

/** Table row: the id selects the row, and `message` is the tooltip when given. */
export function assertActionDisabled(
  schema: TableSchema,
  name: string,
  recordId: string | number,
  message?: string
): void
/** Form: the third argument is the tooltip. A row id is not accepted. */
export function assertActionDisabled(schema: FormSchema, name: string, message?: string): void
export function assertActionDisabled(
  schema: ActionSchema,
  name: string,
  recordIdOrMessage?: string | number,
  message?: string
): void {
  if (isTable(schema)) {
    if (typeof recordIdOrMessage !== 'string' && typeof recordIdOrMessage !== 'number') {
      fail(
        `action "${name}" needs a record id (rows: ${rowIds(schema).join(', ')})`,
        name,
        rowIds(schema)
      )
    }
    assertDisabled(tableView(schema, recordIdOrMessage), name, message)
    return
  }
  const expected =
    message !== undefined
      ? message
      : typeof recordIdOrMessage === 'string'
        ? recordIdOrMessage
        : undefined
  assertDisabled(formView(schema), name, expected)
}

export function assertActionHidden(
  schema: ActionSchema,
  name: string,
  recordId?: string | number
): void {
  if (isTable(schema) && recordId === undefined) {
    hiddenBulk(schema, name)
    return
  }
  const state = view(schema, recordId)
  if (state.allowed.includes(name)) {
    fail(`action "${name}" is available on ${state.label}, not hidden`, name, state.allowed)
  }
  const reason = state.disabled[name]
  if (reason !== undefined) {
    fail(`action "${name}" is disabled on ${state.label}, not hidden`, name, reason)
  }
}

function hiddenBulk(table: TableSchema, name: string): void {
  const bulk = names(table.meta.bulkActions)
  if (bulk.includes(name)) {
    fail(`action "${name}" is available on the table, not hidden`, name, bulk)
  }
  rowActionNeedsId(table, name)
}

function availableBulk(table: TableSchema, name: string): void {
  const bulk = names(table.meta.bulkActions)
  if (bulk.includes(name)) return
  rowActionNeedsId(table, name)
  const actions = names(table.meta.actions)
  fail(
    `action "${name}" is not on the table (actions: ${actions.join(', ')}; bulk: ${bulk.join(', ')})`,
    name,
    [...actions, ...bulk]
  )
}

function rowActionNeedsId(table: TableSchema, name: string): void {
  if (!names(table.meta.actions).includes(name)) return
  const ids = rowIds(table)
  fail(`action "${name}" needs a record id (rows: ${ids.join(', ')})`, name, ids)
}

function assertDisabled(state: ActionView, name: string, message: string | undefined): void {
  const actual = state.disabled[name]
  if (actual === undefined || state.allowed.includes(name)) {
    fail(`action "${name}" is not disabled on ${state.label}`, message ?? name, state.disabled)
  }
  if (message !== undefined && actual !== message) {
    fail(
      `action "${name}" is disabled with ${JSON.stringify(actual)}, expected ${JSON.stringify(message)}`,
      message,
      actual
    )
  }
}

function view(schema: ActionSchema, recordId: string | number | undefined): ActionView {
  if (!isTable(schema)) return formView(schema)
  if (typeof recordId !== 'string' && typeof recordId !== 'number') {
    return fail(
      `action needs a record id (rows: ${rowIds(schema).join(', ')})`,
      recordId,
      rowIds(schema)
    )
  }
  return tableView(schema, recordId)
}

function tableView(table: TableSchema, recordId: string | number): ActionView {
  const row = rowById(table, recordId)
  return {
    label: `row ${row.id}`,
    catalog: [...names(table.meta.actions), ...names(table.meta.bulkActions)],
    allowed: row.actions,
    disabled: row.disabledActions ?? {},
  }
}

function formView(schema: FormSchema): ActionView {
  const disabled = schema.meta.disabledActions ?? {}
  const catalog = names(schema.meta.actions)
  return {
    label: 'the form',
    catalog,
    allowed: catalog.filter((name) => disabled[name] === undefined),
    disabled,
  }
}

function names(specs: ReadonlyArray<{ name: string }>): string[] {
  return specs.map((spec) => spec.name)
}

function isTable(schema: ActionSchema): schema is TableSchema {
  return 'rows' in schema && 'columns' in schema
}
