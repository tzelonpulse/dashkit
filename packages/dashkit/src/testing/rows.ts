import type { TableRow, TableSchema } from '../schema/table_types.ts'
import { fail } from './fail.ts'

export function rowIds(table: TableSchema): Array<string | number> {
  return table.rows.map((row) => row.id)
}

export function rowById(table: TableSchema, id: string | number): TableRow {
  const row = table.rows.find((candidate) => String(candidate.id) === String(id))
  if (row) return row
  const ids = rowIds(table)
  return fail(`no row with id ${id} (rows: ${ids.join(', ')})`, id, ids)
}
