import type { HttpContext } from '@adonisjs/core/http'
// Type-only side effect: applies the HttpRequest.validateUsing augmentation
import type {} from '@adonisjs/core/providers/vinejs_provider'
import type { DashkitRegistry } from '../registry.ts'
import { buildForm } from '../schema/builder.ts'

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

  const schema = buildForm(resource, {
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
