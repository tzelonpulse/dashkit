import type { CanFn } from '../authorization.ts'
import type { ResourceDefinition } from '../define_resource.ts'
import { humanize } from '../fields.ts'
import { buildActionSpec } from './builder.ts'
import type { TableColumn, TableSchema } from './table_types.ts'
import type { ActionSpec } from './types.ts'

export interface BuildTableOptions {
  page: number
  perPage: number
  sort?: { key: string; dir: 'asc' | 'desc' } | null
  search?: string | null
  /** URL prefix the dashkit routes are mounted under, e.g. "/admin" */
  prefix: string
  /** Ability check for meta.abilities. Absent = allow all. */
  can?: CanFn
}

export async function buildTable<T>(
  resource: ResourceDefinition<T>,
  options: BuildTableOptions
): Promise<TableSchema> {
  const { page, perPage, search, prefix } = options
  const can: CanFn = options.can ?? (() => true)

  const columns: TableColumn[] = (resource.table?.() ?? []).map((def) => ({
    key: def.key,
    label: def.labelText ?? humanize(def.key),
    sortable: def.isSortable,
    kind: def.kind,
  }))

  // Reject sorts the table never offered — query params are user input
  const sortableKeys = new Set(columns.filter((col) => col.sortable).map((col) => col.key))
  const sort = options.sort && sortableKeys.has(options.sort.key) ? options.sort : null

  const result = await resource.source.list({
    page,
    perPage,
    ...(sort && { sort }),
    ...(search && { search }),
  })

  const base = `${trimTrailingSlash(prefix)}/${resource.name}`

  // Row actions: only confirm-style — form actions need a record in scope
  // to resolve fill(), which rows don't have at build time.
  const actions: ActionSpec[] = []
  for (const def of resource.actions?.() ?? []) {
    if (def.formDefs) continue
    actions.push(await buildActionSpec(def, base, trimTrailingSlash(prefix)))
  }

  return {
    resource: resource.name,
    columns,
    rows: result.rows.map((row) => ({
      id: (row as Record<string, unknown>)[resource.idKey] as string | number,
      values: resource.serialize(row),
    })),
    pagination: {
      page: result.page,
      perPage: result.perPage,
      total: result.total,
      lastPage: Math.max(1, Math.ceil(result.total / result.perPage)),
    },
    sort,
    search: search ?? null,
    meta: {
      idKey: resource.idKey,
      urls: { index: base, create: `${base}/create` },
      abilities: {
        create: await can('create'),
        update: true,
        delete: true,
      },
      actions,
    },
  }
}

function trimTrailingSlash(prefix: string): string {
  return prefix.endsWith('/') ? prefix.slice(0, -1) : prefix
}
