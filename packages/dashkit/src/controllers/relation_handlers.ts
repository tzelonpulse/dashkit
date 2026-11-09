import type { HttpContext } from '@adonisjs/core/http'
// Type-only side effect: applies the HttpRequest.validateUsing augmentation
import type {} from '@adonisjs/core/providers/vinejs_provider'
import type { ResourceAbility } from '../authorization.ts'
import { rawFilterBag } from '../filters.ts'
import { ScopedSource } from '../data_source/scoped_source.ts'
import type { ResourceDefinition } from '../define_resource.ts'
import type { DashkitRegistry } from '../registry.ts'
import { buildForm } from '../schema/builder.ts'
import { buildRelations } from '../schema/relation_builder.ts'
import { resourceLabels } from '../schema/resource_labels.ts'
import type { RelationQuery, RelationSchema } from '../schema/relation_types.ts'
import type { UploadService } from '../uploads/upload_service.ts'
import {
  accessFor,
  canFor,
  ensureAuthorized,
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
    perPage: Math.min(100, Number(rel.perPage) || 15),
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
  page: 'edit' | 'view'
): Promise<RelationSchema | undefined> {
  const definitions = resource.relations?.() ?? []
  if (definitions.length === 0) return undefined

  const qs = ctx.request.qs()
  const ownerBase = `${trimSlash(registry.prefix)}/${resource.name}/${ownerId}`

  return buildRelations({
    definitions,
    resolve: (name) => (registry.has(name) ? registry.get(name) : null),
    ownerId,
    ownerBase,
    pageUrl: page === 'edit' ? `${ownerBase}/edit` : ownerBase,
    prefix: registry.prefix,
    active: typeof qs.relation === 'string' ? qs.relation : null,
    query: parseRelQuery(qs),
    readOnly: page === 'view',
    can: (child, ability, record) => canFor(child, ctx)(ability, record),
    access: (child, ability, record) => accessFor(child, ctx)(ability, record),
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

  const definition = (parent.relations?.() ?? []).find((item) => item.resource === ctx.params.name)
  if (!definition || !registry.has(definition.resource)) {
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
