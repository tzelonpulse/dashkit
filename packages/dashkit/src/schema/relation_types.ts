import type { TableSchema } from './table_types.ts'

/** Namespaced table state read from ?rel[page]=&rel[q]=&rel[filter][status]= */
export interface RelationQuery {
  page: number
  perPage: number
  sort?: { key: string; dir: 'asc' | 'desc' } | null
  search?: string | null
  filters?: Record<string, string> | null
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
