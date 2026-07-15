import type { HttpContext } from '@adonisjs/core/http'
// Type-only side effect: applies the HttpRequest.validateUsing augmentation
import type {} from '@adonisjs/core/providers/vinejs_provider'
import type { DashkitRegistry } from '../registry.ts'
import { buildForm } from '../schema/builder.ts'
import { buildTable } from '../schema/table_builder.ts'

/**
 * Local structural type for ctx.inertia so dashkit compiles against any
 * @adonisjs/inertia version. Verified against the real adapter in the
 * example app's functional tests.
 */
interface InertiaLike {
  render(component: string, props?: Record<string, unknown>): unknown
}

function inertiaOf(ctx: HttpContext): InertiaLike {
  return (ctx as HttpContext & { inertia: InertiaLike }).inertia
}

export async function handleRelationOptions(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = registry.get(ctx.params.resource)

  if (!resource.source.options) {
    return ctx.response.badRequest({
      message: `Resource "${resource.name}" source does not implement options()`,
    })
  }

  const options = await resource.source.options(
    ctx.params.field,
    String(ctx.request.input('q', ''))
  )

  return ctx.response.json(options)
}

export async function handleIndex(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = registry.get(ctx.params.resource)
  const qs = ctx.request.qs()

  const dir = qs.dir === 'desc' ? 'desc' : 'asc'
  const table = await buildTable(resource, {
    page: Math.max(1, Number(qs.page) || 1),
    perPage: Math.min(100, Number(qs.perPage) || 15),
    sort: typeof qs.sort === 'string' && qs.sort !== '' ? { key: qs.sort, dir } : null,
    search: typeof qs.q === 'string' && qs.q !== '' ? qs.q : null,
    prefix: registry.prefix,
  })

  return inertiaOf(ctx).render('dashkit/index', { table })
}

export async function handleCreate(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = registry.get(ctx.params.resource)

  const queryString = ctx.request.qs()
  const input = Object.keys(queryString).length > 0 ? queryString : null

  const schema = await buildForm(resource, {
    operation: 'create',
    input,
    prefix: registry.prefix,
  })

  return inertiaOf(ctx).render('dashkit/form', { schema })
}

export async function handleStore(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = registry.get(ctx.params.resource)

  const payload = await ctx.request.validateUsing(resource.validator as any)
  const record = await resource.source.create(payload as Record<string, unknown>)
  const id = (record as Record<string, unknown>)[resource.idKey]

  return ctx.response
    .redirect()
    .toPath(`${registry.prefix}/${resource.name}/${id}/edit`)
}

export async function handleShow(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = registry.get(ctx.params.resource)
  const record = await resource.source.find(ctx.params.id)

  if (!record) {
    return ctx.response.notFound({
      message: `Resource "${resource.name}" with id "${ctx.params.id}" not found`,
    })
  }

  const schema = await buildForm(resource, {
    operation: 'view',
    record,
    prefix: registry.prefix,
  })

  return inertiaOf(ctx).render('dashkit/form', { schema })
}

export async function handleDestroy(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = registry.get(ctx.params.resource)
  const record = await resource.source.find(ctx.params.id)

  if (!record) {
    return ctx.response.notFound({
      message: `Resource "${resource.name}" with id "${ctx.params.id}" not found`,
    })
  }

  await resource.source.delete(ctx.params.id)

  return ctx.response.redirect().toPath(`${registry.prefix}/${resource.name}`)
}

export async function handleEdit(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = registry.get(ctx.params.resource)
  const record = await resource.source.find(ctx.params.id)

  if (!record) {
    return ctx.response.notFound({
      message: `Resource "${resource.name}" with id "${ctx.params.id}" not found`,
    })
  }

  // A reactive partial reload (router.reload({ only: ['schema'], data }))
  // arrives as a GET with the client's current form state in the query
  // string; visibleWhen predicates are re-evaluated against it.
  const queryString = ctx.request.qs()
  const input = Object.keys(queryString).length > 0 ? queryString : null

  const schema = await buildForm(resource, {
    operation: 'edit',
    record,
    input,
    prefix: registry.prefix,
  })

  return inertiaOf(ctx).render('dashkit/form', { schema })
}

export async function handleUpdate(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = registry.get(ctx.params.resource)

  // VineJS is the validation authority — schema hints were advisory only
  const payload = await ctx.request.validateUsing(resource.validator as any)
  await resource.source.update(ctx.params.id, payload as Record<string, unknown>)

  return ctx.response
    .redirect()
    .toPath(`${registry.prefix}/${resource.name}/${ctx.params.id}/edit`)
}
