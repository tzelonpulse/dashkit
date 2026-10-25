import type { CanFn } from '../authorization.ts'
import type { DataSource } from '../data_source/types.ts'
import type { ResourceDefinition } from '../define_resource.ts'
import { humanize } from '../fields.ts'
import { buildActionSpec } from './builder.ts'
import type { FilterSpec, TableColumn, TableSchema } from './table_types.ts'
import type { ActionSpec } from './types.ts'

export interface BuildTableOptions {
  page: number
  perPage: number
  sort?: { key: string; dir: 'asc' | 'desc' } | null
  search?: string | null
  /** Applied filter values, keyed by filter key (raw user input) */
  filters?: Record<string, string> | null
  /** URL prefix the dashkit routes are mounted under, e.g. "/admin" */
  prefix: string
  /** Ability check for meta.abilities. Absent = allow all. */
  can?: CanFn
  /** Overrides resource.source — a ScopedSource for relation managers */
  source?: DataSource<any>
  /** Row link base. Defaults to `${prefix}/${resource}`. Action URLs stay on the resource. */
  urls?: { index: string; create: string }
  /** Columns and filters dropped from the schema (the owner foreign key) */
  omitKeys?: string[]
  /** View pages: no create, no edit link, no row or bulk actions */
  readOnly?: boolean
  /** Embedded on an owner page — the client visits this URL with namespaced query */
  embed?: { url: string; query: string; relation: string }
}

export async function buildTable<T>(
  resource: ResourceDefinition<T>,
  options: BuildTableOptions
): Promise<TableSchema> {
  const { page, perPage, search, prefix } = options
  const can: CanFn = options.can ?? (() => true)

  const omit = new Set(options.omitKeys ?? [])
  const columns: TableColumn[] = (resource.table?.() ?? [])
    .filter((def) => !omit.has(def.key))
    .map((def) => ({
      key: def.key,
      label: def.labelText ?? humanize(def.key),
      sortable: def.isSortable,
      kind: def.kind,
    }))

  // Reject sorts the table never offered — query params are user input
  const sortableKeys = new Set(columns.filter((col) => col.sortable).map((col) => col.key))
  const sort = options.sort && sortableKeys.has(options.sort.key) ? options.sort : null

  const filterSpecs: FilterSpec[] = (resource.filters?.() ?? [])
    .filter((def) => !omit.has(def.key))
    .map((def) => ({
      key: def.key,
      label: def.labelText ?? humanize(def.key),
      type: def.type,
      options: def.optionsList,
    }))

  // Same rule as sort: only keys the table actually offers as filters
  const filterKeys = new Set(filterSpecs.map((spec) => spec.key))
  const filters: Record<string, string> = {}
  for (const [key, value] of Object.entries(options.filters ?? {})) {
    if (filterKeys.has(key) && value !== '') filters[key] = value
  }

  const result = await (options.source ?? resource.source).list({
    page,
    perPage,
    ...(sort && { sort }),
    ...(search && { search }),
    ...(Object.keys(filters).length > 0 && { filters }),
  })

  const base = `${trimTrailingSlash(prefix)}/${resource.name}`
  const urls = options.urls ?? { index: base, create: `${base}/create` }

  // Row actions: only confirm-style — form actions need a record in scope
  // to resolve fill(), which rows don't have at build time.
  const actions: ActionSpec[] = []
  const bulkActions: ActionSpec[] = []
  if (!options.readOnly) {
    for (const def of resource.actions?.() ?? []) {
      if (def.formDefs) continue
      const spec = await buildActionSpec(def, base, trimTrailingSlash(prefix))
      if (def.isBulk) bulkActions.push({ ...spec, bulk: true })
      else actions.push(spec)
    }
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
    filters,
    meta: {
      idKey: resource.idKey,
      urls,
      abilities: {
        create: options.readOnly ? false : await can('create'),
        update: !options.readOnly,
        delete: !options.readOnly,
      },
      actions,
      bulkActions,
      filters: filterSpecs,
      ...(options.embed && { embed: options.embed }),
    },
  }
}

function trimTrailingSlash(prefix: string): string {
  return prefix.endsWith('/') ? prefix.slice(0, -1) : prefix
}
