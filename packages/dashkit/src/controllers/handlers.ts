import { createReadStream } from 'node:fs'
import { normalize } from 'node:path'
import { stat } from 'node:fs/promises'
import type { HttpContext } from '@adonisjs/core/http'
// Type-only side effect: applies the HttpRequest.validateUsing augmentation
import type {} from '@adonisjs/core/providers/vinejs_provider'
import type { ActionResult, ToastSpec } from '../actions.ts'
import type { CanFn, ResourceAbility } from '../authorization.ts'
import type { ResourceDefinition } from '../define_resource.ts'
import { FieldDef, RepeaterDef, type FormDef } from '../fields.ts'
import type { DashkitRegistry } from '../registry.ts'
import { buildForm } from '../schema/builder.ts'
import { buildNav } from '../schema/nav_builder.ts'
import { buildTable } from '../schema/table_builder.ts'
import type { UploadService } from '../uploads/upload_service.ts'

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

/**
 * Success feedback via the standard session-flash → shared-props → toast
 * pipeline. Structural so dashkit compiles without @adonisjs/session; a
 * session-less host just gets no flash.
 */
function flashSuccess(ctx: HttpContext, message: string) {
  const session = (ctx as HttpContext & { session?: { flash(key: string, value: string): void } })
    .session
  session?.flash('success', message)
}

/** Per-request ability check bound to one resource's authorize hook */
function canFor(resource: ResourceDefinition<any>, ctx: HttpContext): CanFn {
  return (ability, record) =>
    resource.authorize ? resource.authorize({ http: ctx, ability, record }) : true
}

/**
 * Enforce an ability — the REAL gate; schema abilities/action filtering are
 * only UI truth-telling. Returns false after sending the 403.
 */
async function ensureAuthorized(
  ctx: HttpContext,
  resource: ResourceDefinition<any>,
  ability: ResourceAbility,
  record?: unknown
): Promise<boolean> {
  if (await canFor(resource, ctx)(ability, record)) return true
  ctx.response.forbidden({
    message: `Not authorized to ${ability} on resource "${resource.name}"`,
  })
  return false
}

/**
 * Nav rides every full page render; reactive partial reloads skip it.
 * Resources failing viewAny disappear from the menu entirely.
 */
async function navProps(registry: DashkitRegistry, ctx: HttpContext) {
  const visible: ResourceDefinition<any>[] = []
  for (const resource of registry.all()) {
    if (await canFor(resource, ctx)('viewAny')) visible.push(resource)
  }
  return {
    nav: await buildNav(visible, { prefix: registry.prefix, brand: registry.brand }),
  }
}

function labelFor(resourceName: string): string {
  const singular = resourceName.endsWith('s') ? resourceName.slice(0, -1) : resourceName
  return singular.charAt(0).toUpperCase() + singular.slice(1)
}

/** Top-level file-field keys of a resource's form (repeater rows: deferred) */
function fileFieldKeys(resource: ResourceDefinition<any>): string[] {
  const keys: string[] = []

  function walk(defs: FormDef[]) {
    for (const def of defs) {
      if (def instanceof FieldDef) {
        if (def.type === 'file') keys.push(def.key)
      } else if (!(def instanceof RepeaterDef)) {
        walk(def.children)
      }
    }
  }

  walk(resource.form())
  return keys
}

/**
 * Promote temp tokens in the validated payload to permanent keys (§11.5).
 * Runs after validation, before persist. Returns the old keys to delete
 * once the persist succeeds (explicit replace/remove — never GC, §11.6).
 */
async function promoteFileFields(
  resource: ResourceDefinition<any>,
  payload: Record<string, unknown>,
  uploads: UploadService,
  existing?: Record<string, unknown> | null
): Promise<string[]> {
  const staleKeys: string[] = []

  for (const key of fileFieldKeys(resource)) {
    if (!(key in payload)) continue
    const next = payload[key]
    const previous = existing?.[key]

    if (typeof next === 'string' && uploads.isTempToken(next)) {
      payload[key] = await uploads.promote(next, { dir: resource.name })
    }

    if (typeof previous === 'string' && previous !== '' && previous !== payload[key]) {
      staleKeys.push(previous)
    }
  }

  return staleKeys
}

/** POST :prefix/uploads — out-of-band multipart; the form only ever sees the token */
export async function handleUpload(ctx: HttpContext, uploads: UploadService) {
  const file = ctx.request.file('file', { size: '25mb' })
  if (!file || !file.tmpPath) {
    return ctx.response.badRequest({ message: 'Expected a single "file" upload' })
  }

  // opportunistic sweep — cancelled forms need no cleanup code (§11.4)
  uploads.pruneExpired().catch(() => {})

  const auth = (ctx as HttpContext & { auth?: { user?: { id: string | number } } }).auth
  const stored = await uploads.store(file.tmpPath, {
    name: file.clientName,
    mime: `${file.type ?? 'application'}/${file.subtype ?? 'octet-stream'}`,
    size: file.size,
    userId: auth?.user?.id,
  })

  const prefix = ctx.request.url().replace(/\/uploads$/, '')
  return ctx.response.json({
    ...stored,
    previewUrl: `${prefix}/uploads/${stored.token}/preview`,
  })
}

/** GET :prefix/uploads/:token/preview — stream a temp upload back */
export async function handleUploadPreview(ctx: HttpContext, uploads: UploadService) {
  const info = await uploads.info(ctx.params.token)
  if (!info) {
    return ctx.response.notFound({ message: 'Unknown or expired upload token' })
  }

  // temp files are stored extension-less, so download() can't infer the
  // type — stream with the mime recorded at upload time
  ctx.response.header('content-type', info.mime)
  return ctx.response.stream(createReadStream(info.path))
}

/** GET :prefix/files/* — serve a promoted file by its permanent key */
export async function handleFile(ctx: HttpContext, uploads: UploadService) {
  const key = normalize((ctx.params['*'] as string[]).join('/'))
  if (key.startsWith('..') || key.startsWith('/')) {
    return ctx.response.badRequest({ message: 'Invalid file key' })
  }

  const path = uploads.absolutePathFor(key)
  const exists = await stat(path).catch(() => null)
  if (!exists) {
    return ctx.response.notFound({ message: 'File not found' })
  }

  return ctx.response.download(path)
}

/**
 * POST :prefix/:resource/actions/:name — body { recordId?, ...formFields }.
 * The action's own VineJS validator is the authority for form input (vine
 * strips unknown keys, so recordId never leaks into data). The response is
 * JSON ActionResult, not a redirect — the client interprets it (§9.5).
 */
export async function handleAction(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = registry.get(ctx.params.resource)
  const definition = resource.actions?.().find((def) => def.name === ctx.params.name)

  if (!definition?.handler) {
    return ctx.response.notFound({
      message: `Unknown action "${ctx.params.name}" on resource "${resource.name}"`,
    })
  }

  const data = definition.validatorRef
    ? ((await ctx.request.validateUsing(definition.validatorRef as any)) as Record<
        string,
        unknown
      >)
    : {}

  const ability = definition.abilityName ?? definition.name
  const can = canFor(resource, ctx)

  let record: unknown = null
  let records: unknown[] | undefined
  let skipped = 0

  if (definition.isBulk) {
    const recordIds = (ctx.request.input('recordIds') ?? []) as Array<string | number>
    if (!Array.isArray(recordIds) || recordIds.length === 0) {
      return ctx.response.badRequest({ message: 'Bulk action requires recordIds' })
    }

    // per-record authorization: unauthorized records are skipped, not fatal
    records = []
    for (const id of recordIds) {
      const row = await resource.source.find(id)
      if (!row) continue
      if (await can(ability, row)) records.push(row)
      else skipped += 1
    }

    if (records.length === 0) {
      return ctx.response.forbidden({
        message: `Not authorized to ${ability} any of the selected records`,
      })
    }
  } else {
    const recordId = ctx.request.input('recordId')
    record = recordId ? await resource.source.find(recordId) : null
    if (recordId && !record) {
      return ctx.response.notFound({
        message: `Resource "${resource.name}" with id "${recordId}" not found`,
      })
    }

    if (!(await ensureAuthorized(ctx, resource, ability, record))) {
      return
    }
  }

  let collectedToast: ToastSpec | undefined
  const notify = {
    success: (message: string) => (collectedToast = { type: 'success', message }),
    info: (message: string) => (collectedToast = { type: 'info', message }),
    error: (message: string) => (collectedToast = { type: 'error', message }),
  }

  const result: ActionResult =
    (await definition.handler({
      record,
      records,
      data,
      source: resource.source,
      notify,
      http: ctx,
    })) ?? {}

  return ctx.response.json({
    ...result,
    toast: result.toast ?? collectedToast,
    ...(skipped > 0 && { skipped }),
  })
}

export async function handleRelationOptions(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = registry.get(ctx.params.resource)
  if (!(await ensureAuthorized(ctx, resource, 'viewAny'))) return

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
  if (!(await ensureAuthorized(ctx, resource, 'viewAny'))) return
  const qs = ctx.request.qs()

  const dir = qs.dir === 'desc' ? 'desc' : 'asc'
  // ?filter[status]=draft parses to qs.filter = { status: 'draft' }
  const appliedFilters =
    qs.filter && typeof qs.filter === 'object'
      ? Object.fromEntries(
          Object.entries(qs.filter as Record<string, unknown>).map(([key, value]) => [
            key,
            String(value),
          ])
        )
      : null

  const table = await buildTable(resource, {
    page: Math.max(1, Number(qs.page) || 1),
    perPage: Math.min(100, Number(qs.perPage) || 15),
    sort: typeof qs.sort === 'string' && qs.sort !== '' ? { key: qs.sort, dir } : null,
    search: typeof qs.q === 'string' && qs.q !== '' ? qs.q : null,
    filters: appliedFilters,
    prefix: registry.prefix,
    can: canFor(resource, ctx),
  })

  return inertiaOf(ctx).render('dashkit/index', { table, ...(await navProps(registry, ctx)) })
}

export async function handleCreate(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = registry.get(ctx.params.resource)
  if (!(await ensureAuthorized(ctx, resource, 'create'))) return

  const queryString = ctx.request.qs()
  const input = Object.keys(queryString).length > 0 ? queryString : null

  const schema = await buildForm(resource, {
    operation: 'create',
    input,
    prefix: registry.prefix,
    can: canFor(resource, ctx),
  })

  return inertiaOf(ctx).render('dashkit/form', { schema, ...(await navProps(registry, ctx)) })
}

export async function handleStore(
  ctx: HttpContext,
  registry: DashkitRegistry,
  uploads: UploadService
) {
  const resource = registry.get(ctx.params.resource)
  if (!(await ensureAuthorized(ctx, resource, 'create'))) return

  const payload = (await ctx.request.validateUsing(resource.validator as any)) as Record<
    string,
    unknown
  >
  await promoteFileFields(resource, payload, uploads)
  const record = await resource.source.create(payload)
  const id = (record as Record<string, unknown>)[resource.idKey]

  flashSuccess(ctx, `${labelFor(resource.name)} created`)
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

  if (!(await ensureAuthorized(ctx, resource, 'view', record))) return

  const schema = await buildForm(resource, {
    operation: 'view',
    record,
    prefix: registry.prefix,
    can: canFor(resource, ctx),
  })

  return inertiaOf(ctx).render('dashkit/form', { schema, ...(await navProps(registry, ctx)) })
}

export async function handleDestroy(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = registry.get(ctx.params.resource)
  const record = await resource.source.find(ctx.params.id)

  if (!record) {
    return ctx.response.notFound({
      message: `Resource "${resource.name}" with id "${ctx.params.id}" not found`,
    })
  }

  if (!(await ensureAuthorized(ctx, resource, 'delete', record))) return

  await resource.source.delete(ctx.params.id)

  flashSuccess(ctx, `${labelFor(resource.name)} deleted`)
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

  if (!(await ensureAuthorized(ctx, resource, 'update', record))) return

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
    can: canFor(resource, ctx),
  })

  return inertiaOf(ctx).render('dashkit/form', { schema, ...(await navProps(registry, ctx)) })
}

export async function handleUpdate(
  ctx: HttpContext,
  registry: DashkitRegistry,
  uploads: UploadService
) {
  const resource = registry.get(ctx.params.resource)

  const existing = await resource.source.find(ctx.params.id)
  if (!(await ensureAuthorized(ctx, resource, 'update', existing))) return

  // VineJS is the validation authority — schema hints were advisory only
  const payload = (await ctx.request.validateUsing(resource.validator as any)) as Record<
    string,
    unknown
  >
  const staleKeys = await promoteFileFields(
    resource,
    payload,
    uploads,
    existing ? resource.serialize(existing) : null
  )

  await resource.source.update(ctx.params.id, payload)

  // only after a successful persist do replaced/removed files get deleted
  for (const key of staleKeys) {
    await uploads.remove(key)
  }

  flashSuccess(ctx, `${labelFor(resource.name)} saved`)
  return ctx.response
    .redirect()
    .toPath(`${registry.prefix}/${resource.name}/${ctx.params.id}/edit`)
}
