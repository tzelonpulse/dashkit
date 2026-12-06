import type { HttpContext } from '@adonisjs/core/http'
import type { ActionDef } from '../actions.ts'
import type { AccessFn, CanFn } from '../authorization.ts'
import type { ColumnDef } from '../columns.ts'
import type { DataSource, ListParams } from '../data_source/types.ts'
import type { ResourceDefinition } from '../define_resource.ts'
import { humanize } from '../fields.ts'
import { resolveFileUrl } from '../files.ts'
import { resolveActionAccess, type ActionAccessContext } from './action_access.ts'
import { buildActionSpec } from './builder.ts'
import { buildFilterIndicators } from '../filter_indicators.ts'
import { EMPTY_RELATION_TOKEN, parseFilterInput, resolveRelationFilters, toFilterSpec } from '../filters.ts'
import { appliedGroup, groupValue, type AppliedGroup, type GroupDef } from '../groups.ts'
import { planAggregates, type PlannedAggregate } from '../summaries.ts'
import { resolvePerPage } from '../pagination.ts'
import { resolveEmptyState } from './empty_state.ts'
import type { ColumnSummary, FilterIndicator, TableColumn, TableRow, TableSchema } from './table_types.ts'
import type { ActionSpec } from './types.ts'

export interface BuildTableOptions<T = any> {
  page: number
  /**
   * Page size from a direct caller. Stays a number. Handlers that have a
   * query string pass that string as `rawPerPage` and a placeholder here.
   */
  perPage: number
  /**
   * Unparsed `?perPage=`. When this key is present, even as `undefined`,
   * it is what gets resolved and `perPage` is ignored.
   */
  rawPerPage?: unknown
  sort?: { key: string; dir: 'asc' | 'desc' } | null
  search?: string | null
  /** Raw filter input, keyed by filter key. Absent keys use defaults. */
  filters?: Record<string, unknown> | null
  /** URL prefix the dashkit routes are mounted under, e.g. "/admin" */
  prefix: string
  /** Ability check for meta.abilities and per-row checks. Absent = allow all. */
  can?: CanFn
  /**
   * Same check as `can`, with the denial message. Handlers pass `accessFor`.
   * Absent = derive a message-free result from `can`.
   */
  access?: AccessFn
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
  /**
   * Requested `?group=` and `?groupDir=`. An unknown key or a direction
   * other than `desc` is ignored (the direction falls back to `asc`).
   * Relation tables leave this unset and pass `allowGroups: false`.
   */
  group?: { key: string; dir: string } | null
  /**
   * Index tables group. Relation managers and embedded tables pass false
   * so `groups` stays off the schema and `list` is not called with `group`.
   */
  allowGroups?: boolean
  /** POST target for actions. Defaults to the resource. Relation actions use the owner route. */
  actionBase?: string
  /** Replaces `resource.actions()`. A many-to-many manager passes its own actions. */
  actionDefs?: ActionDef<T>[]
  /** Columns appended after the resource table (pivot attributes). */
  extraColumns?: ColumnDef[]
  /** Values merged onto each serialized row (pivot attributes from `$extras`). */
  extraValues?: (row: T) => Record<string, unknown>
  /** When false, the New button stays off. Many-to-many has no nested create. */
  allowCreate?: boolean
}

export async function buildTable<T>(
  resource: ResourceDefinition<T>,
  options: BuildTableOptions<T>
): Promise<TableSchema> {
  const { page, search, prefix } = options
  const perPage = resolvePerPage(requestedPerPage(options), {
    options: resource.perPageOptions,
    defaultPerPage: resource.defaultPerPage,
  })
  const can: CanFn = options.can ?? (() => true)
  const access: AccessFn =
    options.access ??
    (async (ability, record) => ({ allowed: Boolean(await can(ability, record)) }))

  const omit = new Set(options.omitKeys ?? [])
  const columnDefs = [
    ...(resource.table?.() ?? []).filter((def) => !omit.has(def.key)),
    ...(options.extraColumns ?? []),
  ]
  const source = options.source ?? resource.source
  const prepared = prepareGrouping(resource, columnDefs, options, source)
  const { columns, grouping } = prepared
  const panelPrefix = mountPrefix(prefix)

  // Image URL rewrite is per column, not per cell. Relation tables call
  // this same builder, so they pick the list up with no extra path.
  const imageKeys = columns.flatMap((column) => (column.kind === 'image' ? [column.key] : []))

  // Reject sorts the table never offered — query params are user input
  const sort = prepared.sort
  const listSort = prepared.listSort

  // Same rule as sort: only filters the table actually offers. The owner
  // foreign key is omitted, so it cannot override the ScopedSource scope.
  const filterDefs = (resource.filters?.() ?? []).filter((def) => !omit.has(def.key))
  const parsed = parseFilterInput(filterDefs, options.filters)
  // Resolve drops unknown relation ids before list(), and preloads options
  // in the same round of queries.
  const resolved = await resolveRelationFilters(
    filterDefs,
    parsed,
    options.source ?? resource.source,
    options.http?.logger
  )
  const filterIndicators = buildFilterIndicators(
    filterDefs,
    parsed,
    indicatorLabels(filterDefs, resolved),
    EMPTY_RELATION_TOKEN
  )

  const base = `${trimTrailingSlash(prefix)}/${resource.name}`
  const actionBase = options.actionBase ?? base
  const echoedSearch = search ?? null
  const { result, summaries } = await loadPage(source, columnDefs, {
    page,
    perPage,
    sort: listSort,
    search: echoedSearch,
    filters: parsed.values,
    filterQueries: parsed.filterQueries,
    dateRanges: parsed.dateRanges,
    ...(prepared.listGroup && { group: prepared.listGroup }),
  })

  const urls = options.urls ?? { index: base, create: `${base}/create` }

  // One spec per table, not per row. A form action is `form: 'lazy'` plus
  // `formUrl`. fill(), option loaders, and hints run when the modal opens,
  // not here. A disabled row stays a name in `disabledActions`; the client
  // renders that button from the bare spec, without `formUrl`.
  const actionDefs = options.actionDefs ?? resource.actions?.() ?? []
  const collected = options.readOnly
    ? { actions: [], bulkActions: [], headerActions: [], rowActionDefs: [] }
    : await collectActions(actionDefs, actionBase, trimTrailingSlash(prefix), resource, {
        http: options.http,
        can,
        access,
      })
  const { actions, bulkActions, headerActions, rowActionDefs } = collected

  const accessContext: ActionAccessContext = {
    http: options.http,
    can,
    access,
  }
  const rows = await Promise.all(
    result.rows.map((row) =>
      buildRow(
        resource,
        row,
        rowActionDefs,
        accessContext,
        options.readOnly === true,
        imageKeys,
        prefix,
        options.extraValues,
        columnDefs,
        grouping
      )
    )
  )

  return {
    resource: resource.name,
    columns,
    rows,
    ...groupFields(prepared.groupDefs, grouping),
    ...summaryField(summaries),
    pagination: {
      page: result.page,
      perPage: result.perPage,
      total: result.total,
      lastPage: Math.max(1, Math.ceil(result.total / result.perPage)),
      ...pageSizeFields(resource),
    },
    sort,
    search: echoedSearch,
    filters: parsed.echo,
    filterIndicators,
    meta: {
      idKey: resource.idKey,
      urls,
      prefix: panelPrefix,
      abilities: {
        create: options.readOnly || options.allowCreate === false ? false : await can('create'),
        update: !options.readOnly,
        delete: !options.readOnly,
      },
      actions,
      bulkActions,
      ...(headerActions.length > 0 ? { headerActions } : {}),
      filters: filterDefs.map((def) =>
        toFilterSpec(def, {
          optionsUrl: `${base}/filter-rel/${def.key}`,
          selectedLabels: resolved.selectedLabels[def.key],
          preloadedOptions: resolved.preloaded[def.key],
        })
      ),
      ...(options.embed && { embed: options.embed }),
      ...emptyStateMeta(resource, result.total, echoedSearch, filterIndicators),
    },
  }
}

function prepareGrouping<T>(
  resource: ResourceDefinition<T>,
  columnDefs: ColumnDef[],
  options: BuildTableOptions<T>,
  source: DataSource<unknown>
) {
  const groupDefs = options.allowGroups === false ? [] : (resource.groups?.() ?? [])
  const grouping = appliedGroup(groupDefs, options.group)
  // ApiSource can sort by one column. The group replaces the user's sort,
  // and the headers stop being sortable for this response.
  const suspendSort = Boolean(grouping && source.groupReplacesSort)
  const columns = columnDefs.map((def) => plainHeader(toTableColumn(def), suspendSort))
  const applied = appliedSortFor(columnDefs, suspendSort ? null : options.sort)
  return {
    groupDefs,
    grouping,
    columns,
    sort: applied.echoed,
    listSort: applied.list,
    listGroup: listGroup(grouping),
  }
}

function plainHeader(column: TableColumn, suspendSort: boolean): TableColumn {
  if (!suspendSort || !column.sortable) return column
  return { ...column, sortable: false }
}

function listGroup(
  grouping: AppliedGroup | null
): { key: string; dir: 'asc' | 'desc'; preload?: string } | undefined {
  if (!grouping) return undefined
  if (!grouping.def.preloadRelation) return { key: grouping.def.key, dir: grouping.dir }
  return { key: grouping.def.key, dir: grouping.dir, preload: grouping.def.preloadRelation }
}

function groupFields(
  defs: readonly GroupDef[],
  grouping: AppliedGroup | null
): { groups: Array<{ key: string; label: string }>; group: { key: string; dir: 'asc' | 'desc' } | null } | Record<string, never> {
  if (defs.length === 0) return {}
  return {
    groups: defs.map((def) => ({ key: def.key, label: def.labelFor() })),
    group: grouping ? { key: grouping.def.key, dir: grouping.dir } : null,
  }
}

function rowGroup(
  grouping: AppliedGroup | null,
  row: unknown,
  columns: readonly { key: string; kind: string }[]
): { __group: { value: string | null; title: string } } | Record<string, never> {
  if (!grouping) return {}
  const booleanColumn = columns.some((column) => column.key === grouping.def.key && column.kind === 'boolean')
  const value = groupValue((row as Record<string, unknown>)[grouping.def.key], {
    boolean: booleanColumn,
  })
  return { __group: { value, title: grouping.def.titleFor(row, value) } }
}

/** A declared default is echoed on its own. Options stay off until declared. */
function pageSizeFields<T>(resource: ResourceDefinition<T>): {
  options?: number[]
  defaultPerPage?: number
} {
  return {
    ...(resource.perPageOptions && { options: resource.perPageOptions }),
    ...(resource.defaultPerPage !== undefined && { defaultPerPage: resource.defaultPerPage }),
  }
}

function requestedPerPage(options: BuildTableOptions): unknown {
  return Object.hasOwn(options, 'rawPerPage') ? options.rawPerPage : options.perPage
}

function summaryField(
  summaries: Record<string, ColumnSummary[]> | undefined
): { summaries: Record<string, ColumnSummary[]> } | Record<string, never> {
  return summaries ? { summaries } : {}
}

async function loadPage<T>(
  source: DataSource<T>,
  columnDefs: ColumnDef[],
  input: {
    page: number
    perPage: number
    sort: { key: string; dir: 'asc' | 'desc' } | null
    search: string | null
    filters?: Record<string, unknown>
    filterQueries?: ListParams['filterQueries']
    dateRanges?: ListParams['dateRanges']
    group?: { key: string; dir: 'asc' | 'desc'; preload?: string }
  }
) {
  const listParams = {
    page: input.page,
    perPage: input.perPage,
    ...(input.sort && { sort: input.sort }),
    ...(input.group && { group: input.group }),
    ...(input.search && { search: input.search }),
    ...(input.filters && Object.keys(input.filters).length > 0 && { filters: input.filters }),
    ...(input.filterQueries && { filterQueries: input.filterQueries }),
    ...(input.dateRanges && { dateRanges: input.dateRanges }),
  }
  const planned = planAggregates(columnDefs)
  // list (page + total) and aggregate start together. No aggregate call
  // when the resource has no summaries or the source has no capability.
  const [result, aggregateValues] = await Promise.all([
    source.list(listParams),
    aggregatePromise(source, planned, listParams),
  ])
  return { result, summaries: summariesFor(planned, aggregateValues) }
}

function aggregatePromise<T>(
  source: DataSource<T>,
  planned: PlannedAggregate[],
  list: {
    search?: string
    filters?: Record<string, unknown>
    filterQueries?: ListParams['filterQueries']
    dateRanges?: ListParams['dateRanges']
  }
): Promise<Record<string, number | null> | undefined> {
  if (planned.length === 0 || !source.aggregate) return Promise.resolve(undefined)
  return source.aggregate({
    aggregates: planned.map(({ alias, fn, column }) => ({ alias, fn, column })),
    ...(list.search ? { search: list.search } : {}),
    ...(list.filters ? { filters: list.filters } : {}),
    ...(list.filterQueries ? { filterQueries: list.filterQueries } : {}),
    ...(list.dateRanges ? { dateRanges: list.dateRanges } : {}),
  })
}

function summariesFor(
  planned: PlannedAggregate[],
  values: Record<string, number | null> | undefined
): Record<string, ColumnSummary[]> | undefined {
  if (!values) return undefined
  const summaries: Record<string, ColumnSummary[]> = {}
  for (const item of planned) {
    const list = summaries[item.column] ?? []
    const value = values[item.alias]
    list.push({ kind: item.fn, label: item.label, value: value === undefined ? null : value })
    summaries[item.column] = list
  }
  return summaries
}

function emptyStateMeta<T>(
  resource: ResourceDefinition<T>,
  total: number,
  search: string | null,
  indicators: FilterIndicator[]
) {
  const emptyState = resolveEmptyState(resource, total, search, indicators)
  return emptyState ? { emptyState } : {}
}

interface CollectedActions<T> {
  actions: ActionSpec[]
  bulkActions: ActionSpec[]
  headerActions: ActionSpec[]
  rowActionDefs: ActionDef<T>[]
}

async function collectActions<T>(
  defs: ActionDef<T>[],
  actionBase: string,
  prefix: string,
  resource: ResourceDefinition<T>,
  access: ActionAccessContext
): Promise<CollectedActions<T>> {
  const collected: CollectedActions<T> = {
    actions: [],
    bulkActions: [],
    headerActions: [],
    rowActionDefs: [],
  }
  for (const def of defs) {
    await placeAction(def, collected, actionBase, prefix, resource, access)
  }
  return collected
}

async function placeAction<T>(
  def: ActionDef<T>,
  collected: CollectedActions<T>,
  actionBase: string,
  prefix: string,
  resource: ResourceDefinition<T>,
  access: ActionAccessContext
) {
  if (def.isBulk && def.formDefs) return
  const spec = await buildActionSpec(def, actionBase, prefix, { resource })
  if (def.isHeader) {
    await placeHeader(def, spec, collected, actionBase, access)
    return
  }
  placeRow(def, spec, collected, actionBase)
}

async function placeHeader<T>(
  def: ActionDef<T>,
  spec: ActionSpec,
  collected: CollectedActions<T>,
  actionBase: string,
  access: ActionAccessContext
) {
  const decision = await resolveActionAccess(def, null, access)
  if (decision.state !== 'allowed') return
  collected.headerActions.push(lazySpec(def, spec, actionBase))
}

function placeRow<T>(
  def: ActionDef<T>,
  spec: ActionSpec,
  collected: CollectedActions<T>,
  actionBase: string
) {
  if (def.isBulk) {
    collected.bulkActions.push({ ...spec, bulk: true })
    return
  }
  collected.actions.push(lazySpec(def, spec, actionBase))
  collected.rowActionDefs.push(def)
}

function lazySpec<T>(def: ActionDef<T>, spec: ActionSpec, actionBase: string): ActionSpec {
  if (!def.formDefs) return spec
  return { ...spec, form: 'lazy', formUrl: `${actionBase}/actions/${def.name}/form` }
}

function appliedSortFor(
  defs: ColumnDef[],
  requested: { key: string; dir: 'asc' | 'desc' } | null | undefined
): {
  echoed: { key: string; dir: 'asc' | 'desc' } | null
  list: { key: string; dir: 'asc' | 'desc' } | null
} {
  const sources = new Map<string, string>()
  for (const def of defs) {
    if (!def.isSortable) continue
    sources.set(def.key, def.sortSourceKey ?? def.key)
  }
  if (!requested || !sources.has(requested.key)) return { echoed: null, list: null }
  const sourceKey = sources.get(requested.key)
  if (!sourceKey) return { echoed: null, list: null }
  return { echoed: requested, list: { key: sourceKey, dir: requested.dir } }
}

function toTableColumn(def: ColumnDef): TableColumn {
  const base = {
    key: def.key,
    label: def.labelText ?? humanize(def.key),
    sortable: def.isSortable,
    ...(def.toggleableSpec ? { toggleable: def.toggleableSpec } : {}),
  }
  const spec = def.spec

  switch (spec.kind) {
    case 'text':
    case 'datetime':
      return { ...base, kind: spec.kind }
    case 'boolean':
      return spec.format
        ? { ...base, kind: 'boolean', format: spec.format }
        : { ...base, kind: 'boolean' }
    case 'custom':
      return { ...base, kind: 'custom', component: spec.component, props: spec.props }
    case 'badge':
      return spec.format
        ? { ...base, kind: 'badge', format: spec.format }
        : { ...base, kind: 'badge' }
    case 'number':
      return { ...base, kind: 'number', format: spec.format }
    case 'money':
      return { ...base, kind: 'money', format: spec.format }
    case 'icon':
      return { ...base, kind: 'icon', format: spec.format }
    case 'image':
      return { ...base, kind: 'image', format: spec.format }
    default: {
      const exhaustive: never = spec
      return exhaustive
    }
  }
}

function applyColumnState<T>(
  defs: ColumnDef[],
  row: T,
  values: Record<string, unknown>
): Record<string, unknown> {
  let next = values
  for (const def of defs) {
    if (!def.stateFn) continue
    if (next === values) next = { ...values }
    next[def.key] = def.stateFn(row)
  }
  return next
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

/**
 * Per-row abilities sit next to `values`, never inside them. A read-only
 * table still asks `can('view', row)` (the View link) and forces update,
 * delete, and the action list off. Otherwise each row's checks run together.
 */
async function buildRow<T>(
  resource: ResourceDefinition<T>,
  row: T,
  rowActionDefs: ActionDef<T>[],
  access: ActionAccessContext,
  readOnly: boolean,
  imageKeys: string[],
  prefix: string,
  extraValues: ((row: T) => Record<string, unknown>) | undefined,
  columnDefs: ColumnDef[],
  grouping: AppliedGroup | null
): Promise<TableRow> {
  const id = (row as Record<string, unknown>)[resource.idKey] as string | number
  const values = rewriteImageValues(
    applyColumnState(columnDefs, row, { ...resource.serialize(row), ...extraValues?.(row) }),
    imageKeys,
    prefix
  )

  const grouped = rowGroup(grouping, row, columnDefs)

  if (readOnly) {
    return {
      id,
      values,
      ...grouped,
      abilities: { view: Boolean(await access.can('view', row)), update: false, delete: false },
      actions: [],
    }
  }

  const [view, update, deleteAllowed, actionAccess] = await Promise.all([
    access.can('view', row),
    access.can('update', row),
    access.can('delete', row),
    Promise.all(rowActionDefs.map((def) => resolveActionAccess(def, row, access))),
  ])

  const actions: string[] = []
  const disabledActions: Record<string, string> = {}
  for (const [index, decision] of actionAccess.entries()) {
    const name = rowActionDefs[index].name
    if (decision.state === 'allowed') actions.push(name)
    else if (decision.state === 'disabled') disabledActions[name] = decision.message
  }

  return {
    id,
    values,
    ...grouped,
    abilities: {
      view: Boolean(view),
      update: Boolean(update),
      delete: Boolean(deleteAllowed),
    },
    actions,
    ...(Object.keys(disabledActions).length > 0 ? { disabledActions } : {}),
  }
}

/**
 * Chip labels prefer the existence lookup. A source that cannot resolve
 * labels leaves that map empty, and a preloaded option supplies the same
 * fallback the client used to compute.
 */
function indicatorLabels(
  defs: Array<{ type: string; key: string }>,
  resolved: { selectedLabels: Record<string, Record<string, string>>; preloaded: Record<string, Array<{ value: unknown; label: string }>> }
): Record<string, Record<string, string>> {
  const labels: Record<string, Record<string, string>> = {}
  for (const def of defs) {
    if (def.type !== 'relation') continue
    const map = { ...resolved.selectedLabels[def.key] }
    for (const option of resolved.preloaded[def.key] ?? []) {
      const id = String(option.value)
      if (id === EMPTY_RELATION_TOKEN) continue
      if (!Object.prototype.hasOwnProperty.call(map, id)) map[id] = option.label
    }
    labels[def.key] = map
  }
  return labels
}

function trimTrailingSlash(prefix: string): string {
  return prefix.endsWith('/') ? prefix.slice(0, -1) : prefix
}

/** `/` and `''` are the site root. A trailing slash does not change the key. */
function mountPrefix(prefix: string): string {
  const trimmed = trimTrailingSlash(prefix)
  return trimmed === '' ? '/' : trimmed
}
