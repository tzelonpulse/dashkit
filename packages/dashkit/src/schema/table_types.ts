import type { ColumnKind } from '../columns.ts'
import type { ActionSpec, OptionSpec } from './types.ts'

export interface FilterSpec {
  key: string
  label: string
  type: 'select'
  options: OptionSpec[]
}

export interface TableColumn {
  key: string
  label: string
  sortable: boolean
  kind: ColumnKind
}

export interface TableRow {
  /** The record identifier (resource.idKey), regardless of transformer output */
  id: string | number
  /** Serialized cell values keyed by column key */
  values: Record<string, unknown>
}

export interface TableSchema {
  resource: string
  columns: TableColumn[]
  rows: TableRow[]
  pagination: {
    page: number
    perPage: number
    total: number
    lastPage: number
  }
  /** Applied sort, echoed back — null when none (or when rejected) */
  sort: { key: string; dir: 'asc' | 'desc' } | null
  search: string | null
  /** Applied filter values, echoed back (only keys defined as filters) */
  filters: Record<string, string>
  meta: {
    idKey: string
    urls: { index: string; create: string }
    abilities: Record<string, boolean>
    /** Row actions — confirm-style only (form actions need a record in scope) */
    actions: ActionSpec[]
    /** Actions operating on the row selection */
    bulkActions: ActionSpec[]
    filters: FilterSpec[]
    /**
     * Present when this table is embedded on an owner page. Visits go to
     * `url` with the table state nested under `query` (?rel[page]=…).
     */
    embed?: { url: string; query: string; relation: string }
  }
}
