import type { TableSchema } from '../schema/table_types.ts'
import { fail } from './fail.ts'
import { rowById, rowIds } from './rows.ts'

export function assertTableHasColumns(
  table: TableSchema,
  keys: readonly string[],
  options?: { exact?: boolean }
): void {
  const actual = table.columns.map((column) => column.key)
  if (options?.exact) {
    const sameOrder =
      actual.length === keys.length && actual.every((key, index) => key === keys[index])
    if (!sameOrder) {
      fail(
        `table columns are ${actual.join(', ')}; expected ${keys.join(', ')} in that order`,
        [...keys],
        actual
      )
    }
    return
  }

  const missing = keys.filter((key) => !actual.includes(key))
  if (missing.length > 0) {
    fail(
      `table is missing columns: ${missing.join(', ')} (columns: ${actual.join(', ')})`,
      [...keys],
      actual
    )
  }
}

/**
 * Each partial matches `row.values` by subset. `id` selects the row and is
 * not compared to a cell. Without `id`, any row may match.
 */
export function assertRowsInclude(
  table: TableSchema,
  partials: ReadonlyArray<Record<string, unknown>>
): void {
  for (const partial of partials) includeRow(table, partial)
}

function includeRow(table: TableSchema, partial: Record<string, unknown>): void {
  const values = valuePartial(partial)
  const id = rowId(partial)
  if (id !== undefined) {
    const row = rowById(table, id)
    if (!subset(row.values, values)) {
      fail(
        `row ${id} values do not include ${JSON.stringify(values)} (${describeValues(row.values, values)})`,
        values,
        picked(row.values, values)
      )
    }
    return
  }

  const match = table.rows.find((row) => subset(row.values, values))
  if (!match) {
    const ids = rowIds(table)
    fail(`no row includes ${JSON.stringify(values)} (rows: ${ids.join(', ')})`, values, ids)
  }
}

function rowId(partial: Record<string, unknown>): string | number | undefined {
  const id = partial.id
  if (typeof id === 'string' || typeof id === 'number') return id
  return undefined
}

function valuePartial(partial: Record<string, unknown>): Record<string, unknown> {
  const values: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(partial)) {
    if (key !== 'id' || (typeof value !== 'string' && typeof value !== 'number')) values[key] = value
  }
  return values
}

function subset(values: Record<string, unknown>, partial: Record<string, unknown>): boolean {
  return Object.entries(partial).every(([key, value]) => sameValue(values[key], value))
}

function picked(
  values: Record<string, unknown>,
  partial: Record<string, unknown>
): Record<string, unknown> {
  const actual: Record<string, unknown> = {}
  for (const key of Object.keys(partial)) actual[key] = values[key]
  return actual
}

function describeValues(values: Record<string, unknown>, partial: Record<string, unknown>): string {
  return Object.keys(partial)
    .map((key) => `${key}: ${JSON.stringify(values[key])}`)
    .join(', ')
}

function sameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((item, index) => sameValue(item, right[index]))
  }
  if (isRecord(left) && isRecord(right)) {
    const keys = Object.keys(left)
    if (keys.length !== Object.keys(right).length) return false
    return keys.every((key) => sameValue(left[key], right[key]))
  }
  return false
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
