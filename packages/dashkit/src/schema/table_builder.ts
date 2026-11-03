import type { HttpContext } from '@adonisjs/core/http'
import type { ActionDef } from '../actions.ts'
import type { CanFn } from '../authorization.ts'
import type { ColumnDef } from '../columns.ts'
import type {
  BadgeColumnFormat,
  IconColumnFormat,
  ImageColumnFormat,
  MoneyColumnFormat,
  NumberColumnFormat,
} from '../columns.ts'
import type { DataSource } from '../data_source/types.ts'
import type { ResourceDefinition } from '../define_resource.ts'
import { humanize } from '../fields.ts'
import { resolveFileUrl } from '../files.ts'
import { isActionAllowed, type ActionAccessContext } from './action_access.ts'
import { buildActionSpec } from './builder.ts'
import type { FilterSpec, TableColumn, TableRow, TableSchema } from './table_types.ts'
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
  /** Ability check for meta.abilities and per-row checks. Absent = allow all. */
  can?: CanFn
  /** Passed into `.visible()` / `.hidden()`. Handlers always set this. */
  http?: HttpContext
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
    .map((def) => toTableColumn(def))

  // Image URL rewrite is per column, not per cell. Relation tables call
  // this same builder, so they pick the list up with no extra path.
  const imageKeys = columns.flatMap((column) => (column.kind === 'image' ? [column.key] : []))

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
  const rowActionDefs: ActionDef<T>[] = []
  if (!options.readOnly) {
    for (const def of resource.actions?.() ?? []) {
      if (def.formDefs) continue
      const spec = await buildActionSpec(def, base, trimTrailingSlash(prefix))
      if (def.isBulk) bulkActions.push({ ...spec, bulk: true })
      else {
        actions.push(spec)
        rowActionDefs.push(def)
      }
    }
  }

  const access: ActionAccessContext = {
    http: options.http,
    can,
  }
  const rows = await Promise.all(
    result.rows.map((row) =>
      buildRow(resource, row, rowActionDefs, access, options.readOnly === true, imageKeys, prefix)
    )
  )

  return {
    resource: resource.name,
    columns,
    rows,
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

/**
 * Per-row abilities sit next to `values`, never inside them. A read-only
 * table still asks `can('view', row)` (the View link) and forces update,
 * delete, and the action list off. Otherwise each row's checks run together.
 */
function toTableColumn(def: ColumnDef): TableColumn {
  const base = {
    key: def.key,
    label: def.labelText ?? humanize(def.key),
    sortable: def.isSortable,
  }

  switch (def.kind) {
    case 'text':
    case 'datetime':
    case 'boolean':
      return { ...base, kind: def.kind }
    case 'badge': {
      const format = def.format as BadgeColumnFormat | undefined
      return format ? { ...base, kind: 'badge', format } : { ...base, kind: 'badge' }
    }
    case 'number':
      return { ...base, kind: 'number', format: (def.format ?? {}) as NumberColumnFormat }
    case 'money':
      return { ...base, kind: 'money', format: def.format as MoneyColumnFormat }
    case 'icon':
      return { ...base, kind: 'icon', format: def.format as IconColumnFormat }
    case 'image':
      return {
        ...base,
        kind: 'image',
        format: (def.format ?? { size: 40, rounded: false }) as ImageColumnFormat,
      }
    default: {
      const exhaustive: never = def.kind
      return exhaustive
    }
  }
}

function rewriteImageValues(
  values: Record<string, unknown>,
  imageKeys: string[],
  prefix: string
): Record<string, unknown> {
  if (imageKeys.length === 0) return values
  const next = { ...values }
  for (const key of imageKeys) {
    if (key in next) next[key] = resolveFileUrl(prefix, next[key])
  }
  return next
}

async function buildRow<T>(
  resource: ResourceDefinition<T>,
  row: T,
  rowActionDefs: ActionDef<T>[],
  access: ActionAccessContext,
  readOnly: boolean,
  imageKeys: string[],
  prefix: string
): Promise<TableRow> {
  const id = (row as Record<string, unknown>)[resource.idKey] as string | number
  const values = rewriteImageValues(resource.serialize(row), imageKeys, prefix)

  if (readOnly) {
    return {
      id,
      values,
      abilities: { view: Boolean(await access.can('view', row)), update: false, delete: false },
      actions: [],
    }
  }

  const [view, update, deleteAllowed, ...actionFlags] = await Promise.all([
    access.can('view', row),
    access.can('update', row),
    access.can('delete', row),
    ...rowActionDefs.map((def) => isActionAllowed(def, row, access)),
  ])

  return {
    id,
    values,
    abilities: {
      view: Boolean(view),
      update: Boolean(update),
      delete: Boolean(deleteAllowed),
    },
    actions: rowActionDefs.filter((_, index) => actionFlags[index]).map((def) => def.name),
  }
}

function trimTrailingSlash(prefix: string): string {
  return prefix.endsWith('/') ? prefix.slice(0, -1) : prefix
}
