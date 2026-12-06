import type { HttpContext } from '@adonisjs/core/http'
import type { AccessFn, AccessResult, ResourceAbility } from '../authorization.ts'
import { column, type ColumnDef } from '../columns.ts'
import { PivotScopedSource } from '../data_source/pivot_scoped_source.ts'
import { ScopedSource } from '../data_source/scoped_source.ts'
import type { DataSource, ManyToManyCapability } from '../data_source/types.ts'
import type { ResourceDefinition } from '../define_resource.ts'
import { humanize, type FieldDef } from '../fields.ts'
import type { RelationDef } from '../relations.ts'
import { resourceLabels } from './resource_labels.ts'
import type { RelationQuery, RelationSchema, RelationTab } from './relation_types.ts'
import { buildTable, type BuildTableOptions } from './table_builder.ts'

const CHILD_ABILITIES = new Set<ResourceAbility>(['viewAny', 'view', 'create', 'update', 'delete'])

export interface BuildRelationsOptions {
  definitions: RelationDef[]
  /** Null when the named resource is not registered */
  resolve: (name: string) => ResourceDefinition<any> | null
  ownerId: string | number
  /**
   * The owner's source. Required for belongsToMany: `manyToMany()` lives
   * there, not on the related resource.
   */
  ownerSource?: DataSource<any>
  /** Owner record URL without a page, e.g. "/admin/posts/7" */
  ownerBase: string
  /** Page the embedded table visits, e.g. "/admin/posts/7/edit" */
  pageUrl: string
  prefix: string
  /** ?relation= — falls back to the first visible manager. Matched on `def.name`. */
  active: string | null
  query: RelationQuery
  /** View pages hide create, edit, and row actions */
  readOnly: boolean
  can: (
    resource: ResourceDefinition<any>,
    ability: ResourceAbility,
    record?: unknown
  ) => Promise<boolean> | boolean
  /** Same check as `can`, with the denial message. Handlers pass `accessFor`. */
  access?: (
    resource: ResourceDefinition<any>,
    ability: ResourceAbility,
    record?: unknown
  ) => Promise<AccessResult> | AccessResult
  /**
   * Parent attach/detach check. `record` is the related row for detach
   * and is ignored for attach. Absent allows those abilities.
   */
  relationAccess?: AccessFn
  /** Passed through to the child table so `.visible()` / `.hidden()` see the request. */
  http?: HttpContext
}

/**
 * Compile an owner's relation managers. The active one becomes a TableSchema
 * scoped to the owner; the rest are tabs with a count badge. A child the
 * current user cannot viewAny is left out entirely. Badges use `count()`
 * (one query) and fall back to `list` when the source has no count.
 */
export async function buildRelations(
  options: BuildRelationsOptions
): Promise<RelationSchema | undefined> {
  const visible: Array<{ def: RelationDef; child: ResourceDefinition<any> }> = []

  for (const def of options.definitions) {
    const child = options.resolve(def.resource)
    if (!child) {
      throw new Error(`Dashkit: relation "${def.resource}" is not a registered resource.`)
    }
    if (!(await options.can(child, 'viewAny'))) continue
    visible.push({ def, child })
  }

  if (visible.length === 0) return undefined

  const active = visible.find((entry) => entry.def.name === options.active) ?? visible[0]

  const tabs: RelationTab[] = []
  for (const entry of visible) {
    const source = scopedSource(entry.def, entry.child, options)
    const total = await counted(source)
    tabs.push({
      name: entry.def.name,
      label: entry.def.labelText ?? humanize(entry.def.resource),
      badge: total > 0 ? total : null,
    })
  }

  const table = await buildTable(active.child, tableOptions(active.def, active.child, options))
  return { active: active.def.name, tabs, table }
}

async function counted(source: DataSource<any>): Promise<number> {
  if (source.count) return source.count({ page: 1, perPage: 1 })
  const page = await source.list({ page: 1, perPage: 1 })
  return page.total
}

function scopedSource(
  def: RelationDef,
  child: ResourceDefinition<any>,
  options: BuildRelationsOptions
): DataSource<any> {
  if (def.kind === 'hasMany') {
    return new ScopedSource(child.source, def.foreignKey, options.ownerId)
  }
  return new PivotScopedSource(openCapability(def, child, options), options.ownerId, child.source)
}

function openCapability(
  def: RelationDef,
  child: ResourceDefinition<any>,
  options: BuildRelationsOptions
): ManyToManyCapability<any> {
  const ownerSource = options.ownerSource
  if (!ownerSource?.manyToMany) {
    throw new Error(
      `Dashkit: relation "${def.name}" requires a source with manyToMany(). ApiSource supports HasMany only.`
    )
  }
  return ownerSource.manyToMany(def.name, {
    pivotColumns: def.pivotKeys,
    recordTitle: def.recordTitle,
    searchColumns: child.source.searchColumns,
    scope: def.attachQueryFn,
  })
}

function tableOptions(
  def: RelationDef,
  child: ResourceDefinition<any>,
  options: BuildRelationsOptions
): BuildTableOptions {
  const shared: BuildTableOptions = {
    page: options.query.page,
    perPage: options.query.perPage,
    ...(Object.hasOwn(options.query, 'rawPerPage') ? { rawPerPage: options.query.rawPerPage } : {}),
    sort: options.query.sort,
    search: options.query.search,
    filters: options.query.filters,
    prefix: options.prefix,
    can: (ability, record) => gate(def, child, options, ability, record, 'can'),
    access: (ability, record) => gate(def, child, options, ability, record, 'access'),
    http: options.http,
    readOnly: options.readOnly,
    embed: { url: options.pageUrl, query: 'rel', relation: def.name },
    source: scopedSource(def, child, options),
    // Grouping is index-only. A relation table never sends `group`.
    allowGroups: false,
  }

  if (def.kind === 'hasMany') {
    const collection = `${options.ownerBase}/relations/${def.name}`
    return {
      ...shared,
      urls: { index: collection, create: `${collection}/create` },
      omitKeys: [def.foreignKey],
    }
  }

  const prefix = trimSlash(options.prefix)
  return {
    ...shared,
    urls: { index: `${prefix}/${child.name}`, create: `${prefix}/${child.name}/create` },
    actionBase: `${options.ownerBase}/relations/${def.name}`,
    actionDefs: def.resolvedActions(resourceLabels(child).singular),
    extraColumns: def.pivot.map(pivotColumn),
    extraValues: (row) => pivotValues(row, def.pivotKeys),
    allowCreate: false,
  }
}

function gate(
  def: RelationDef,
  child: ResourceDefinition<any>,
  options: BuildRelationsOptions,
  ability: ResourceAbility,
  record: unknown,
  mode: 'can'
): Promise<boolean> | boolean
function gate(
  def: RelationDef,
  child: ResourceDefinition<any>,
  options: BuildRelationsOptions,
  ability: ResourceAbility,
  record: unknown,
  mode: 'access'
): Promise<AccessResult>
function gate(
  def: RelationDef,
  child: ResourceDefinition<any>,
  options: BuildRelationsOptions,
  ability: ResourceAbility,
  record: unknown,
  mode: 'can' | 'access'
): Promise<boolean> | boolean | AccessResult | Promise<AccessResult> {
  if (def.kind === 'belongsToMany' && !CHILD_ABILITIES.has(ability)) {
    return mode === 'can' ? relationAllowed(options, ability, record) : relationResult(options, ability, record)
  }
  if (mode === 'can') return options.can(child, ability, record)
  if (options.access) return options.access(child, ability, record)
  return childResult(options, child, ability, record)
}

async function childResult(
  options: BuildRelationsOptions,
  child: ResourceDefinition<any>,
  ability: ResourceAbility,
  record: unknown
): Promise<AccessResult> {
  return { allowed: Boolean(await options.can(child, ability, record)) }
}

async function relationAllowed(
  options: BuildRelationsOptions,
  ability: ResourceAbility,
  record: unknown
): Promise<boolean> {
  return (await relationResult(options, ability, record)).allowed
}

async function relationResult(
  options: BuildRelationsOptions,
  ability: ResourceAbility,
  record: unknown
): Promise<AccessResult> {
  if (!options.relationAccess) return { allowed: true }
  return options.relationAccess(ability, record)
}

function pivotColumn(def: FieldDef): ColumnDef {
  const col = column(def.key)
  if (def.labelText) col.label(def.labelText)
  return def.type === 'number' ? col.number() : col
}

function pivotValues(row: unknown, keys: string[]): Record<string, unknown> {
  const extras = (row as { $extras?: Record<string, unknown> }).$extras ?? {}
  const values: Record<string, unknown> = {}
  for (const key of keys) {
    const raw = extras[`pivot_${key}`]
    values[key] = raw === undefined ? null : raw
  }
  return values
}

function trimSlash(prefix: string): string {
  return prefix.endsWith('/') ? prefix.slice(0, -1) : prefix
}
