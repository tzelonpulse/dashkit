import type { TableSchema } from './table_types.ts'

/** Namespaced table state read from ?rel[page]=&rel[perPage]=&rel[q]=&rel[filter][status]= */
export interface RelationQuery {
  page: number
  /** Page size from a direct caller. Stays a number. */
  perPage: number
  /**
   * Unparsed `rel[perPage]`. When this key is present, `buildTable` resolves
   * it against the child resource and ignores `perPage`.
   */
  rawPerPage?: unknown
  sort?: { key: string; dir: 'asc' | 'desc' } | null
  search?: string | null
  /** Raw query values. `buildTable` parses them with `parseFilterInput`. */
  filters?: Record<string, unknown> | null
}

export interface RelationTab {
  name: string
  label: string
  /** Null when the relation is empty — same convention as nav badges */
  badge: number | null
}

/**
 * One active child table plus the tab strip. Delivered beside FormSchema
 * so a reactive partial reload of `schema` leaves the table in place.
 */
export interface RelationSchema {
  active: string
  tabs: RelationTab[]
  table: TableSchema
}
