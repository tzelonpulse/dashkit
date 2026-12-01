import type { HttpContext } from '@adonisjs/core/http'
// Type-only side effect: applies the HttpRequest.validateUsing augmentation
import type {} from '@adonisjs/core/providers/vinejs_provider'
import { policyMethod, type AccessResult, type ResourceAbility } from '../authorization.ts'
import { rawFilterBag } from '../filters.ts'
import { PivotScopedSource } from '../data_source/pivot_scoped_source.ts'
import { ScopedSource } from '../data_source/scoped_source.ts'
import { RELATION_OPTIONS_LIMIT, type ManyToManyCapability } from '../data_source/types.ts'
import type { ResourceDefinition } from '../define_resource.ts'
import type { FieldDef } from '../fields.ts'
import type { RelationDef } from '../relations.ts'
import type { DashkitRegistry } from '../registry.ts'
import { toAccessResult } from '../schema/action_access.ts'
import { buildActionForm, buildForm } from '../schema/builder.ts'
import { buildRelations } from '../schema/relation_builder.ts'
import { resourceLabels } from '../schema/resource_labels.ts'
import type { RelationQuery, RelationSchema } from '../schema/relation_types.ts'
import type { SchemaNode } from '../schema/types.ts'
import type { UploadService } from '../uploads/upload_service.ts'
import { runPreparedAction, type PreparedAction } from './action_runner.ts'
import type { ActionDef, RelationActionTarget } from '../actions.ts'
import {
  accessFor,
  canFor,
  denialMessage,
  ensureAuthorized,
  flashError,
  flashSuccess,
  formInputFromQuery,
  inertiaOf,
  navProps,
  promoteFileFields,
  requireResource,
} from './handler_context.ts'

function trimSlash(prefix: string): string {
  return prefix.endsWith('/') ? prefix.slice(0, -1) : prefix
}

/** Numeric route params become numbers so Vine `number()` and Lucid agree. */
function coerceId(raw: string | number): string | number {
  const value = String(raw)
  return /^\d+$/.test(value) ? Number(value) : value
}

function notFound(ctx: HttpContext, name: string, id: string | number) {
  ctx.response.notFound({ message: `Resource "${name}" with id "${id}" not found` })
}

function parseRelQuery(qs: Record<string, unknown>): RelationQuery {
  const rel = qs.rel && typeof qs.rel === 'object' ? (qs.rel as Record<string, unknown>) : {}
  const dir = rel.dir === 'desc' ? 'desc' : 'asc'
  const sort = typeof rel.sort === 'string' && rel.sort !== '' ? rel.sort : null
  const search = typeof rel.q === 'string' && rel.q !== '' ? rel.q : null
  const filters = rawFilterBag(rel.filter)

  return {
    page: Math.max(1, Number(rel.page) || 1),
    // perPage stays a number. rel[perPage] is resolved from rawPerPage.
    perPage: 15,
    rawPerPage: rel.perPage,
    sort: sort ? { key: sort, dir } : null,
    search,
    filters,
  }
}

/** Child tables for an owner page. Undefined when the resource declares none. */
export async function ownerRelations(
  ctx: HttpContext,
  registry: DashkitRegistry,
  resource: ResourceDefinition<any>,
  ownerId: string | number,
  page: 'edit' | 'view',
  owner: unknown
): Promise<RelationSchema | undefined> {
  const definitions = resource.relations?.() ?? []
  if (definitions.length === 0) return undefined

  const qs = ctx.request.qs()
  const ownerBase = `${trimSlash(registry.prefix)}/${resource.name}/${ownerId}`

  return buildRelations({
    definitions,
    resolve: (name) => (registry.has(name) ? registry.get(name) : null),
    ownerId,
    ownerSource: resource.source,
    ownerBase,
    pageUrl: page === 'edit' ? `${ownerBase}/edit` : ownerBase,
    prefix: registry.prefix,
    active: typeof qs.relation === 'string' ? qs.relation : null,
    query: parseRelQuery(qs),
    readOnly: page === 'view',
    can: (child, ability, record) => canFor(child, ctx)(ability, record),
    access: (child, ability, record) => accessFor(child, ctx)(ability, record),
    relationAccess: (ability, related) => relationAbility(resource, ctx, ability, owner, related),
    http: ctx,
  })
}

/** One opened HasMany: the child source pinned to this owner. */
interface OpenedRelation {
  parent: ResourceDefinition<any>
  child: ResourceDefinition<any>
  foreignKey: string
  ownerId: string | number
  childId: string | number | null
  record: unknown
  scoped: ScopedSource<any>
  backUrl: string
}

/**
 * Load the owner, the named child resource, and — when the URL has a child
 * id — that row. Sends 404 or 403 and returns null when the request stops.
 */
async function openRelation(
  ctx: HttpContext,
  registry: DashkitRegistry,
  parentAbility: 'view' | 'update',
  childAbility: ResourceAbility
): Promise<OpenedRelation | null> {
  const parent = requireResource(ctx, registry)
  const parentRecord = await parent.source.find(ctx.params.id)
  if (!parentRecord) {
    notFound(ctx, parent.name, ctx.params.id)
    return null
  }
  if (!(await ensureAuthorized(ctx, parent, parentAbility, parentRecord))) return null

  const definition = (parent.relations?.() ?? []).find((item) => item.name === ctx.params.name)
  if (!definition || definition.kind !== 'hasMany' || !registry.has(definition.resource)) {
    ctx.response.notFound({
      message: `Unknown relation "${ctx.params.name}" on resource "${parent.name}"`,
    })
    return null
  }

  const child = registry.get(definition.resource)
  if (!(await ensureAuthorized(ctx, child, 'viewAny'))) return null

  const ownerId = coerceId(ctx.params.id)
  const childId = ctx.params.childId === undefined ? null : coerceId(ctx.params.childId)
  const scoped = new ScopedSource(child.source, definition.foreignKey, ownerId)
  const record = childId === null ? null : await scoped.find(childId)
  if (childId !== null && !record) {
    notFound(ctx, child.name, ctx.params.childId)
    return null
  }
  if (!(await ensureAuthorized(ctx, child, childAbility, record ?? undefined))) return null

  const ownerBase = `${trimSlash(registry.prefix)}/${parent.name}/${ownerId}`
  const canEditParent = await canFor(parent, ctx)('update', parentRecord)
  const backUrl = `${canEditParent ? `${ownerBase}/edit` : ownerBase}?relation=${encodeURIComponent(child.name)}`

  return {
    parent,
    child,
    foreignKey: definition.foreignKey,
    ownerId,
    childId,
    record,
    scoped,
    backUrl,
  }
}

function collectionUrl(registry: DashkitRegistry, relation: OpenedRelation): string {
  const prefix = trimSlash(registry.prefix)
  return `${prefix}/${relation.parent.name}/${relation.ownerId}/relations/${relation.child.name}`
}

/** The child form, with the owner foreign key omitted and a link back. */
async function renderChildForm(
  ctx: HttpContext,
  registry: DashkitRegistry,
  relation: OpenedRelation,
  operation: 'create' | 'edit' | 'view'
) {
  const collection = collectionUrl(registry, relation)
  const recordUrl = `${collection}/${relation.childId}`

  const schema = await buildForm(relation.child, {
    operation,
    record: operation === 'create' ? null : relation.record,
    input: operation === 'edit' ? formInputFromQuery(ctx.request.qs()) : null,
    prefix: registry.prefix,
    can: canFor(relation.child, ctx),
    access: accessFor(relation.child, ctx),
    http: ctx,
    omitKeys: [relation.foreignKey],
    submit:
      operation === 'create'
        ? { method: 'post', url: collection }
        : { method: 'put', url: recordUrl },
    back: { url: relation.backUrl, label: `Back to ${resourceLabels(relation.parent).singular}` },
  })

  return inertiaOf(ctx).render('dashkit/form', {
    schema,
    ...(await navProps(registry, ctx)),
  })
}

/** Validate, force the owner id, promote files, then create or update. */
async function persistChild(
  ctx: HttpContext,
  relation: OpenedRelation,
  uploads: UploadService
) {
  ctx.request.updateBody({
    ...ctx.request.body(),
    [relation.foreignKey]: relation.ownerId,
  })

  const payload = (await ctx.request.validateUsing(relation.child.validator as any)) as Record<
    string,
    unknown
  >
  const existing = relation.record ? relation.child.serialize(relation.record) : null
  const staleKeys = await promoteFileFields(relation.child, payload, uploads, existing)

  if (relation.childId === null) await relation.scoped.create(payload)
  else await relation.scoped.update(relation.childId, payload)

  for (const key of staleKeys) await uploads.remove(key)
}

function redirectBack(ctx: HttpContext, relation: OpenedRelation, message: string) {
  flashSuccess(ctx, message)
  return ctx.response.redirect().toPath(relation.backUrl)
}

export async function handleRelationCreate(ctx: HttpContext, registry: DashkitRegistry) {
  const relation = await openRelation(ctx, registry, 'update', 'create')
  if (!relation) return
  return renderChildForm(ctx, registry, relation, 'create')
}

export async function handleRelationStore(
  ctx: HttpContext,
  registry: DashkitRegistry,
  uploads: UploadService
) {
  const relation = await openRelation(ctx, registry, 'update', 'create')
  if (!relation) return
  await persistChild(ctx, relation, uploads)
  return redirectBack(ctx, relation, `${resourceLabels(relation.child).singular} created`)
}

export async function handleRelationShow(ctx: HttpContext, registry: DashkitRegistry) {
  const relation = await openRelation(ctx, registry, 'view', 'view')
  if (!relation) return
  return renderChildForm(ctx, registry, relation, 'view')
}

export async function handleRelationEdit(ctx: HttpContext, registry: DashkitRegistry) {
  const relation = await openRelation(ctx, registry, 'update', 'update')
  if (!relation) return
  return renderChildForm(ctx, registry, relation, 'edit')
}

export async function handleRelationUpdate(
  ctx: HttpContext,
  registry: DashkitRegistry,
  uploads: UploadService
) {
  const relation = await openRelation(ctx, registry, 'update', 'update')
  if (!relation) return
  await persistChild(ctx, relation, uploads)
  return redirectBack(ctx, relation, `${resourceLabels(relation.child).singular} saved`)
}

export async function handleRelationDestroy(ctx: HttpContext, registry: DashkitRegistry) {
  const relation = await openRelation(ctx, registry, 'update', 'delete')
  if (!relation || relation.childId === null) return
  await relation.scoped.delete(relation.childId)
  return redirectBack(ctx, relation, `${resourceLabels(relation.child).singular} deleted`)
}

interface OpenedMany {
  parent: ResourceDefinition<any>
  child: ResourceDefinition<any>
  def: RelationDef
  owner: unknown
  ownerId: string | number
  capability: ManyToManyCapability<any>
  pivot: PivotScopedSource<any>
  definition: ActionDef<any>
}

function belongsToManyDef(
  parent: ResourceDefinition<any>,
  registry: DashkitRegistry,
  name: string
): RelationDef | undefined {
  const def = (parent.relations?.() ?? []).find((item) => item.name === name)
  if (!def || def.kind !== 'belongsToMany') return undefined
  if (!registry.has(def.resource)) return undefined
  return def
}

function openCapability(
  parent: ResourceDefinition<any>,
  child: ResourceDefinition<any>,
  def: RelationDef
): ManyToManyCapability<any> | undefined {
  if (typeof parent.source.manyToMany !== 'function') return undefined
  return parent.source.manyToMany(def.name, {
    pivotColumns: def.pivotKeys,
    recordTitle: def.recordTitle,
    searchColumns: child.source.searchColumns,
    scope: def.attachQueryFn,
  })
}

async function loadOwner(
  ctx: HttpContext,
  registry: DashkitRegistry
): Promise<{ parent: ResourceDefinition<any>; owner: unknown } | null> {
  const parent = requireResource(ctx, registry)
  const owner = await parent.source.find(ctx.params.id)
  if (!owner) {
    notFound(ctx, parent.name, ctx.params.id)
    return null
  }
  return { parent, owner }
}

function actionOn(def: RelationDef, child: ResourceDefinition<any>, name: string): ActionDef<any> | undefined {
  return def.resolvedActions(resourceLabels(child).singular).find((item) => item.name === name)
}

/** Parent record, the belongsToMany def, and one of its actions. Null when the response is sent. */
async function openMany(
  ctx: HttpContext,
  registry: DashkitRegistry
): Promise<OpenedMany | null> {
  const loaded = await loadOwner(ctx, registry)
  if (!loaded) return null
  const def = belongsToManyDef(loaded.parent, registry, ctx.params.name)
  if (!def) {
    unknownRelation(ctx, loaded.parent.name)
    return null
  }
  return openManyAction(ctx, registry, loaded.parent, loaded.owner, def)
}

async function openManyAction(
  ctx: HttpContext,
  registry: DashkitRegistry,
  parent: ResourceDefinition<any>,
  owner: unknown,
  def: RelationDef
): Promise<OpenedMany | null> {
  const child = registry.get(def.resource)
  if (!(await ensureAuthorized(ctx, child, 'viewAny'))) return null
  const definition = actionOn(def, child, ctx.params.action)
  if (!definition?.handler) {
    unknownAction(ctx, ctx.params.action, def.name)
    return null
  }
  return assembleMany(ctx, parent, owner, child, def, definition)
}

function assembleMany(
  ctx: HttpContext,
  parent: ResourceDefinition<any>,
  owner: unknown,
  child: ResourceDefinition<any>,
  def: RelationDef,
  definition: ActionDef<any>
): OpenedMany | null {
  const ownerId = coerceId(ctx.params.id)
  const capability = openCapability(parent, child, def)
  if (!capability) {
    ctx.response.badRequest({
      message: `Resource "${parent.name}" does not support many-to-many ("${def.name}").`,
    })
    return null
  }
  return {
    parent,
    child,
    def,
    owner,
    ownerId,
    capability,
    pivot: new PivotScopedSource(capability, ownerId, child.source),
    definition,
  }
}

function unknownRelation(ctx: HttpContext, parentName: string) {
  ctx.response.notFound({
    message: `Unknown relation "${ctx.params.name}" on resource "${parentName}"`,
  })
}

function unknownAction(ctx: HttpContext, action: string, relationName: string) {
  ctx.response.notFound({
    message: `Unknown action "${action}" on relation "${relationName}"`,
  })
}

type RelationGate = { ok: true } & PreparedAction | { ok: false; status: 400 | 403 | 404; message: string }

function isAttachAction(definition: ActionDef<any>): boolean {
  return definition.isHeader || definition.name === 'attach'
}

async function prepareRelationRun(ctx: HttpContext, opened: OpenedMany): Promise<RelationGate> {
  if (isAttachAction(opened.definition)) return prepareAttach(ctx, opened)
  if (opened.definition.isBulk) return prepareBulkDetach(ctx, opened)
  return prepareDetach(ctx, opened)
}

async function prepareAttach(ctx: HttpContext, opened: OpenedMany): Promise<RelationGate> {
  const result = await relationAbility(opened.parent, ctx, 'attach', opened.owner)
  if (result.allowed) return { ok: true, record: null, skipped: 0 }
  return denied(result, `Not authorized to attach on resource "${opened.parent.name}"`)
}

function denied(result: AccessResult, fallback: string): RelationGate {
  return { ok: false, status: 403, message: denialMessage(result, fallback) }
}

async function prepareDetach(ctx: HttpContext, opened: OpenedMany): Promise<RelationGate> {
  const recordId = ctx.request.input('recordId')
  if (!recordId) return { ok: false, status: 400, message: 'Detach requires recordId' }
  const record = await opened.pivot.find(recordId)
  if (!record) {
    return {
      ok: false,
      status: 404,
      message: `Resource "${opened.child.name}" with id "${recordId}" not found`,
    }
  }
  const result = await relationAbility(opened.parent, ctx, 'detach', opened.owner, record)
  if (result.allowed) return { ok: true, record, skipped: 0 }
  return denied(result, `Not authorized to detach on resource "${opened.parent.name}"`)
}

function bulkIds(input: unknown): Array<string | number> | undefined {
  if (!Array.isArray(input) || input.length === 0) return undefined
  return input as Array<string | number>
}

async function prepareBulkDetach(ctx: HttpContext, opened: OpenedMany): Promise<RelationGate> {
  const recordIds = bulkIds(ctx.request.input('recordIds'))
  if (!recordIds) return { ok: false, status: 400, message: 'Bulk action requires recordIds' }
  const kept = await keepDetachable(ctx, opened, recordIds)
  if (kept.records.length === 0) return emptyBulkDetach(kept.skipped)
  return { ok: true, record: null, records: kept.records, skipped: kept.skipped }
}

function emptyBulkDetach(skipped: number): RelationGate {
  if (skipped === 0) {
    return { ok: false, status: 400, message: 'None of the selected records are attached' }
  }
  return { ok: false, status: 403, message: 'Not authorized to detach any of the selected records' }
}

async function keepDetachable(
  ctx: HttpContext,
  opened: OpenedMany,
  recordIds: Array<string | number>
): Promise<{ records: unknown[]; skipped: number }> {
  const rows = await opened.pivot.findMany(recordIds)
  const byId = new Map(rows.map((row) => [String(rowId(row, opened.child.idKey)), row]))
  const decisions = await Promise.all(
    recordIds.map((id) => classifyDetach(ctx, opened, byId.get(String(id))))
  )
  return tallyDetach(decisions)
}

function tallyDetach(
  decisions: Array<{ kind: 'missing' | 'allow' | 'deny'; row?: unknown }>
): { records: unknown[]; skipped: number } {
  const records: unknown[] = []
  let skipped = 0
  for (const decision of decisions) {
    if (decision.kind === 'allow') records.push(decision.row)
    if (decision.kind === 'deny') skipped += 1
  }
  return { records, skipped }
}

async function classifyDetach(
  ctx: HttpContext,
  opened: OpenedMany,
  row: unknown
): Promise<{ kind: 'missing' | 'allow' | 'deny'; row?: unknown }> {
  if (!row) return { kind: 'missing' }
  const result = await relationAbility(opened.parent, ctx, 'detach', opened.owner, row)
  if (result.allowed) return { kind: 'allow', row }
  return { kind: 'deny' }
}

function relationTarget(opened: OpenedMany): RelationActionTarget {
  const { capability, ownerId, def } = opened
  return {
    name: def.name,
    pivotKeys: def.pivotKeys,
    attached: (ids) => capability.attached(ownerId, ids),
    present: (ids) => capability.present(ownerId, ids),
    attach: (rows) => capability.attach(ownerId, rows),
    detach: (ids) => capability.detach(ownerId, ids),
  }
}

function normalizeAttachBody(ctx: HttpContext, pivot: FieldDef[]) {
  const body = { ...ctx.request.body() } as Record<string, unknown>
  const ids = stringList(body.recordIds)
  if (ids) body.recordIds = ids
  for (const item of pivot) coercePivotNumber(body, item)
  ctx.request.updateBody(body)
}

function stringList(raw: unknown): string[] | undefined {
  if (isBlank(raw)) return undefined
  return listed(raw).map((id) => String(id))
}

function isBlank(raw: unknown): boolean {
  return raw === undefined || raw === null || raw === ''
}

function listed(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw
  return [raw]
}

function coercePivotNumber(body: Record<string, unknown>, item: FieldDef) {
  if (item.type !== 'number') return
  const value = body[item.key]
  if (typeof value !== 'string') return
  if (value.trim() === '') return
  body[item.key] = Number(value)
}

function pointAttachSelect(nodes: SchemaNode[], endpoint: string): SchemaNode[] {
  return nodes.map((node) => {
    if (node.type !== 'relation-select' || node.key !== 'recordIds') return node
    return { ...node, source: { ...node.source, endpoint } }
  })
}

function rowId(row: unknown, idKey: string): string | number {
  const id = (row as Record<string, unknown>)[idKey]
  return typeof id === 'string' || typeof id === 'number' ? id : ''
}

const UPDATE_MEMO = Symbol.for('dashkit.relationUpdate')

/**
 * Attach and detach on the parent policy. When `bouncerPolicy` was given a
 * class that does not define the method, every check for that owner uses
 * `update` — resolved once, not by catching Bouncer's error per row.
 * A plain hook or a lazy `() => import(...)` is called with the ability name.
 */
async function relationAbility(
  resource: ResourceDefinition<any>,
  ctx: HttpContext,
  ability: ResourceAbility,
  owner: unknown,
  related?: unknown
): Promise<AccessResult> {
  if (policyMethod(resource.authorize, ability) === 'missing') return onceUpdate(ctx, resource, owner)
  return callAbility(resource, ctx, ability, owner, related)
}

function updateMemoKey(resource: ResourceDefinition<any>, owner: unknown): string {
  return `${resource.name}\0${rowId(owner, resource.idKey)}`
}

function onceUpdate(
  ctx: HttpContext,
  resource: ResourceDefinition<any>,
  owner: unknown
): Promise<AccessResult> {
  const host = ctx as HttpContext & { [UPDATE_MEMO]?: Map<string, Promise<AccessResult>> }
  const bag = (host[UPDATE_MEMO] ??= new Map())
  const key = updateMemoKey(resource, owner)
  const hit = bag.get(key)
  if (hit) return hit
  const pending = callAbility(resource, ctx, 'update', owner)
  bag.set(key, pending)
  return pending
}

async function callAbility(
  resource: ResourceDefinition<any>,
  ctx: HttpContext,
  ability: ResourceAbility,
  owner: unknown,
  related?: unknown
): Promise<AccessResult> {
  if (!resource.authorize) return { allowed: true }
  const args = ability === 'detach' ? [related] : undefined
  const result = await resource.authorize({ http: ctx, ability, record: owner, args })
  return toAccessResult(result)
}

/** GET …/relations/:name/attach-options?q= — unattached rows only. */
export async function handleAttachOptions(ctx: HttpContext, registry: DashkitRegistry) {
  const opened = await openAttachOptions(ctx, registry)
  if (!opened) return
  const options = await opened.capability.options(
    opened.ownerId,
    String(ctx.request.input('q', '')),
    { limit: RELATION_OPTIONS_LIMIT }
  )
  return ctx.response.json(options.slice(0, RELATION_OPTIONS_LIMIT))
}

async function openAttachOptions(ctx: HttpContext, registry: DashkitRegistry) {
  const loaded = await loadOwner(ctx, registry)
  if (!loaded) return undefined
  if (!(await ensureAuthorized(ctx, loaded.parent, 'view', loaded.owner))) return undefined
  const def = belongsToManyDef(loaded.parent, registry, ctx.params.name)
  if (!def) {
    unknownRelation(ctx, loaded.parent.name)
    return undefined
  }
  return authorizeAttachOptions(ctx, loaded.parent, loaded.owner, registry.get(def.resource), def)
}

async function authorizeAttachOptions(
  ctx: HttpContext,
  parent: ResourceDefinition<any>,
  owner: unknown,
  child: ResourceDefinition<any>,
  def: RelationDef
) {
  if (!(await ensureAuthorized(ctx, child, 'viewAny'))) return undefined
  const allowed = await relationAbility(parent, ctx, 'attach', owner)
  if (!allowed.allowed) {
    ctx.response.forbidden({
      message: denialMessage(allowed, `Not authorized to attach on resource "${parent.name}"`),
    })
    return undefined
  }
  const ownerId = coerceId(ctx.params.id)
  const capability = openCapability(parent, child, def)
  if (!capability) {
    ctx.response.badRequest({
      message: `Resource "${parent.name}" does not support many-to-many ("${def.name}").`,
    })
    return undefined
  }
  return { capability, ownerId }
}

/** POST …/relations/:name/actions/:action — flash and redirect, same as handleAction. */
export async function handleRelationAction(ctx: HttpContext, registry: DashkitRegistry) {
  const opened = await openMany(ctx, registry)
  if (!opened) return

  const prepared = await prepareRelationRun(ctx, opened)
  if (!prepared.ok) {
    flashError(ctx, prepared.message)
    return ctx.response.redirect().back()
  }

  if (opened.definition.name === 'attach') normalizeAttachBody(ctx, opened.def.pivot)

  const indexUrl = `${trimSlash(registry.prefix)}/${opened.child.name}`
  return runPreparedAction(ctx, opened.definition, prepared, {
    source: opened.pivot,
    indexUrl,
    owner: opened.owner,
    relation: relationTarget(opened),
    resource: {
      name: opened.child.name,
      labels: resourceLabels(opened.child),
      idKey: opened.child.idKey,
      indexUrl,
    },
  })
}

/** GET …/relations/:name/actions/:action/form — the attach modal. */
export async function handleRelationActionForm(ctx: HttpContext, registry: DashkitRegistry) {
  const opened = await openMany(ctx, registry)
  if (!opened) return
  if (!hasModalForm(opened.definition)) {
    return ctx.response.badRequest({
      message: `Action "${opened.definition.name}" on relation "${opened.def.name}" has no form`,
    })
  }
  const prepared = await prepareRelationRun(ctx, opened)
  if (!prepared.ok) return sendRelationGate(ctx, prepared)
  return ctx.response.json({ form: await attachFormNodes(registry, opened) })
}

function hasModalForm(definition: ActionDef<any>): boolean {
  return Boolean(definition.formDefs) && !definition.isBulk
}

function sendRelationGate(ctx: HttpContext, gate: Extract<RelationGate, { ok: false }>) {
  if (gate.status === 404) return ctx.response.notFound({ message: gate.message })
  if (gate.status === 400) return ctx.response.badRequest({ message: gate.message })
  return ctx.response.forbidden({ message: gate.message })
}

async function attachFormNodes(registry: DashkitRegistry, opened: OpenedMany) {
  const prefix = trimSlash(registry.prefix)
  const base = `${prefix}/${opened.child.name}`
  const form = await buildActionForm(opened.definition, {}, opened.child.source, base, prefix)
  const endpoint = `${prefix}/${opened.parent.name}/${opened.ownerId}/relations/${opened.def.name}/attach-options`
  return pointAttachSelect(form, endpoint)
}
