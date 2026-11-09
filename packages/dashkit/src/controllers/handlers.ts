import { createReadStream } from 'node:fs'
import { normalize } from 'node:path'
import { stat } from 'node:fs/promises'
import type { HttpContext } from '@adonisjs/core/http'
import { FilterDef, rawFilterBag } from '../filters.ts'
import {
  RELATION_OPTIONS_LIMIT,
  type DataSource,
  type RelationLookupOptions,
  type RelationOption,
} from '../data_source/types.ts'
import type { ResourceDefinition } from '../define_resource.ts'
// Type-only side effect: applies the HttpRequest.validateUsing augmentation
import type {} from '@adonisjs/core/providers/vinejs_provider'
import {
  cancelAction,
  isActionCancelled,
  type ActionContext,
  type ActionDef,
  type ActionResult,
  type ToastSpec,
} from '../actions.ts'
import { resolveActionAccess, type ActionAccessContext } from '../schema/action_access.ts'
import type { DashkitRegistry } from '../registry.ts'
import { buildActionForm, buildForm } from '../schema/builder.ts'
import { buildTable } from '../schema/table_builder.ts'
import type { UploadService } from '../uploads/upload_service.ts'
import {
  accessFor,
  canFor,
  denialMessage,
  ensureAuthorized,
  requireResource,
  flashError,
  flashSuccess,
  formInputFromQuery,
  inertiaOf,
  navProps,
  promoteFileFields,
} from './handler_context.ts'
import { resourceLabels } from '../schema/resource_labels.ts'
import { handlePage } from './page_handlers.ts'
import { ownerRelations } from './relation_handlers.ts'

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

type ActionGate =
  | { ok: true; record: unknown; records?: unknown[]; skipped: number }
  | { ok: false; status: 400 | 403 | 404; message: string }

/**
 * Load the records an action may run on. Does not write the response.
 * Anything other than `allowed` is a 403; a disabled action's tooltip
 * does not make the call succeed.
 */
async function prepareActionRun(
  ctx: HttpContext,
  resource: ResourceDefinition<any>,
  definition: ActionDef<any>
): Promise<ActionGate> {
  const ability = definition.abilityName ?? definition.name
  const can = canFor(resource, ctx)
  const access = accessFor(resource, ctx)
  const gate = { http: ctx, can, access }

  if (definition.isBulk) {
    return prepareBulkRun(ctx, resource, definition, ability, gate)
  }

  const recordId = ctx.request.input('recordId')
  const record = recordId ? await resource.source.find(recordId) : null
  if (recordId && !record) {
    return {
      ok: false,
      status: 404,
      message: `Resource "${resource.name}" with id "${recordId}" not found`,
    }
  }

  const decision = await resolveActionAccess(definition, record, gate)
  if (decision.state === 'allowed') return { ok: true, record, skipped: 0 }

  const fallback = `Not authorized to ${ability} on resource "${resource.name}"`
  const result = await access(ability, record ?? undefined)
  return {
    ok: false,
    status: 403,
    message: decision.state === 'disabled' ? decision.message : denialMessage(result, fallback),
  }
}

async function prepareBulkRun(
  ctx: HttpContext,
  resource: ResourceDefinition<any>,
  definition: ActionDef<any>,
  ability: string,
  gate: ActionAccessContext
): Promise<ActionGate> {
  const recordIds = (ctx.request.input('recordIds') ?? []) as Array<string | number>
  if (!Array.isArray(recordIds) || recordIds.length === 0) {
    return { ok: false, status: 400, message: 'Bulk action requires recordIds' }
  }

  // Unauthorized records are skipped. Bulk stays allowed-only.
  const records: unknown[] = []
  let skipped = 0
  for (const id of recordIds) {
    const row = await resource.source.find(id)
    if (!row) continue
    const decision = await resolveActionAccess(definition, row, gate)
    if (decision.state === 'allowed') records.push(row)
    else skipped += 1
  }

  if (records.length === 0) {
    return {
      ok: false,
      status: 403,
      message: `Not authorized to ${ability} any of the selected records`,
    }
  }

  return { ok: true, record: null, records, skipped }
}

/** JSON statuses for the form GET. The POST action flashes 403 and 404 instead. */
function sendGate(ctx: HttpContext, gate: Extract<ActionGate, { ok: false }>) {
  if (gate.status === 400) return ctx.response.badRequest({ message: gate.message })
  if (gate.status === 404) return ctx.response.notFound({ message: gate.message })
  return ctx.response.forbidden({ message: gate.message })
}

/**
 * POST :prefix/:resource/actions/:name — an Inertia endpoint.
 * Authorize first, then Vine. A validation failure is Adonis's own
 * redirect: errors land in the session and the Inertia error bag.
 * Success, denial, cancel, and an unknown record flash a toast and redirect.
 */
export async function handleAction(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = requireResource(ctx, registry)
  const definition = resource.actions?.().find((def) => def.name === ctx.params.name)

  if (!definition?.handler) {
    return ctx.response.notFound({
      message: `Unknown action "${ctx.params.name}" on resource "${resource.name}"`,
    })
  }

  const prepared = await prepareActionRun(ctx, resource, definition)
  if (!prepared.ok) {
    flashError(ctx, prepared.message)
    return ctx.response.redirect().back()
  }
  const { record, records, skipped } = prepared

  // Vine throws on failure. The session middleware flashes the errors
  // and redirects back. Do not catch that exception.
  const data = definition.validatorRef
    ? ((await ctx.request.validateUsing(definition.validatorRef as any)) as Record<
        string,
        unknown
      >)
    : {}

  let collectedToast: ToastSpec | undefined
  const notify = {
    success: (message: string) => (collectedToast = { type: 'success', message }),
    info: (message: string) => (collectedToast = { type: 'info', message }),
    error: (message: string) => (collectedToast = { type: 'error', message }),
  }

  const indexUrl = `${trimSlash(registry.prefix)}/${resource.name}`
  const actionContext: ActionContext<any> = {
    record,
    records,
    data,
    source: resource.source,
    notify,
    http: ctx,
    skipped,
    resource: {
      name: resource.name,
      labels: resourceLabels(resource),
      idKey: resource.idKey,
      indexUrl,
    },
    cancel: cancelAction,
  }

  let result: ActionResult
  try {
    result = await runHandler(definition, actionContext)
  } catch (error) {
    if (!isActionCancelled(error)) throw error
    flashError(ctx, error.message)
    return ctx.response.redirect().back()
  }

  const toast = result.toast ?? collectedToast ?? successToast(definition, actionContext)
  if (toast?.type === 'error') flashError(ctx, toast.message)
  else if (toast) flashSuccess(ctx, toast.message)

  // Opt-in: a record-page run leaves the page that showed the record.
  // A table post still returns to the page that posted.
  if (definition.redirectsToIndexFromRecord && ctx.request.input('context') !== 'table') {
    return ctx.response.redirect().toPath(indexUrl)
  }
  return ctx.response.redirect().back()
}

/**
 * Hooks wrap every action, once around the handler. Bulk delete therefore
 * runs them once around the whole set. `after` does not run when `before`
 * cancels or throws, or when the handler throws.
 */
async function runHandler(
  definition: ActionDef<any>,
  actionContext: ActionContext<any>
): Promise<ActionResult> {
  const handler = definition.handler
  if (!handler) return {}
  if (definition.beforeHook) await definition.beforeHook(actionContext)
  const result = (await handler(actionContext)) ?? {}
  if (definition.afterHook) await definition.afterHook(actionContext)
  return result
}

/**
 * GET :prefix/:resource/actions/:name/form?recordId=
 * The same nodes the record page embeds, for one row's modal.
 * Registered beside the POST action route, before any `/:id` route.
 */
export async function handleActionForm(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = requireResource(ctx, registry)
  const definition = resource.actions?.().find((def) => def.name === ctx.params.name)

  if (!definition?.handler) {
    return ctx.response.notFound({
      message: `Unknown action "${ctx.params.name}" on resource "${resource.name}"`,
    })
  }

  if (!definition.formDefs || definition.isBulk) {
    return ctx.response.badRequest({
      message: `Action "${definition.name}" on resource "${resource.name}" has no form`,
    })
  }

  const prepared = await prepareActionRun(ctx, resource, definition)
  if (!prepared.ok) return sendGate(ctx, prepared)
  if (!prepared.record) {
    return ctx.response.badRequest({ message: 'Form action requires recordId' })
  }

  const prefix = trimSlash(registry.prefix)
  const base = `${prefix}/${resource.name}`
  const form = await buildActionForm(definition, prepared.record, resource.source, base, prefix)
  return ctx.response.json({ form })
}

function trimSlash(prefix: string): string {
  return prefix.endsWith('/') ? prefix.slice(0, -1) : prefix
}

/** Prebuilt success copy, or a `.successNotification()` that replaces it. */
function successToast(definition: ActionDef<any>, ctx: ActionContext): ToastSpec | undefined {
  const message = successMessage(definition, ctx)
  return message === undefined ? undefined : { type: 'success', message }
}

function successMessage(definition: ActionDef<any>, ctx: ActionContext): string | undefined {
  if (definition.successText !== undefined) {
    return typeof definition.successText === 'function'
      ? definition.successText(ctx)
      : definition.successText
  }
  if (!definition.defaultSuccess) return undefined
  const deleted = ctx.records ? ctx.records.length : ctx.record ? 1 : 0
  return definition.defaultSuccess(ctx.resource.labels, { deleted, skipped: ctx.skipped })
}

/**
 * Form fields and relation filters can share a key and still scope their
 * options differently, so each route reads its own definition and then
 * calls this.
 */
async function readRelationOptions(
  ctx: HttpContext,
  resource: ResourceDefinition,
  field: string,
  opts?: RelationLookupOptions
): Promise<RelationOption[] | undefined> {
  const source: DataSource = resource.source
  if (!source.options) {
    ctx.response.badRequest({
      message: `Resource "${resource.name}" source does not implement options()`,
    })
    return undefined
  }

  return source.options(field, String(ctx.request.input('q', '')), {
    ...opts,
    limit: RELATION_OPTIONS_LIMIT,
  })
}

export async function handleRelationOptions(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = requireResource(ctx, registry)
  if (!(await ensureAuthorized(ctx, resource, 'viewAny'))) return
  const options = await readRelationOptions(ctx, resource, ctx.params.field)
  if (!options) return
  return ctx.response.json(options)
}

/** Options for one relation filter, using that filter's scope and label. */
export async function handleFilterRelationOptions(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = requireResource(ctx, registry)
  if (!(await ensureAuthorized(ctx, resource, 'viewAny'))) return

  const def = (resource.filters?.() ?? []).find(
    (item): item is FilterDef =>
      item instanceof FilterDef && item.type === 'relation' && item.key === ctx.params.key
  )
  if (!def) {
    return ctx.response.notFound({
      message: `Unknown relation filter "${ctx.params.key}" on resource "${resource.name}"`,
    })
  }

  const options = await readRelationOptions(ctx, resource, def.key, {
    ...(def.optionsQueryFn ? { scope: def.optionsQueryFn } : {}),
    ...(def.optionLabelFn ? { label: def.optionLabelFn } : {}),
  })
  if (!options) return
  // An upstream that ignores `limit` still cannot ship more than one page.
  return ctx.response.json(options.slice(0, RELATION_OPTIONS_LIMIT))
}

export async function handleIndex(ctx: HttpContext, registry: DashkitRegistry) {
  const page = registry.page(ctx.params.resource)
  if (page) return handlePage(ctx, registry, page)

  const resource = requireResource(ctx, registry)
  if (!(await ensureAuthorized(ctx, resource, 'viewAny'))) return
  const qs = ctx.request.qs()

  const dir = qs.dir === 'desc' ? 'desc' : 'asc'
  // Raw qs.filter, including arrays and empty strings. buildTable parses it.

  const table = await buildTable(resource, {
    page: Math.max(1, Number(qs.page) || 1),
    perPage: Math.min(100, Number(qs.perPage) || 15),
    sort: typeof qs.sort === 'string' && qs.sort !== '' ? { key: qs.sort, dir } : null,
    search: typeof qs.q === 'string' && qs.q !== '' ? qs.q : null,
    filters: rawFilterBag(qs.filter),
    prefix: registry.prefix,
    can: canFor(resource, ctx),
    access: accessFor(resource, ctx),
    http: ctx,
  })

  return inertiaOf(ctx).render('dashkit/index', { table, ...(await navProps(registry, ctx)) })
}

export async function handleCreate(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = requireResource(ctx, registry)
  if (!(await ensureAuthorized(ctx, resource, 'create'))) return

  const queryString = ctx.request.qs()
  const input = Object.keys(queryString).length > 0 ? queryString : null

  const schema = await buildForm(resource, {
    operation: 'create',
    input,
    prefix: registry.prefix,
    can: canFor(resource, ctx),
    access: accessFor(resource, ctx),
    http: ctx,
  })

  return inertiaOf(ctx).render('dashkit/form', { schema, ...(await navProps(registry, ctx)) })
}

export async function handleStore(
  ctx: HttpContext,
  registry: DashkitRegistry,
  uploads: UploadService
) {
  const resource = requireResource(ctx, registry)
  if (!(await ensureAuthorized(ctx, resource, 'create'))) return

  const payload = (await ctx.request.validateUsing(resource.validator as any)) as Record<
    string,
    unknown
  >
  await promoteFileFields(resource, payload, uploads)
  const record = await resource.source.create(payload)
  const id = (record as Record<string, unknown>)[resource.idKey]

  flashSuccess(ctx, `${resourceLabels(resource).singular} created`)
  return ctx.response
    .redirect()
    .toPath(`${registry.prefix}/${resource.name}/${String(id)}/edit`)
}

export async function handleShow(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = requireResource(ctx, registry)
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
    access: accessFor(resource, ctx),
    http: ctx,
  })

  const ownerId = (record as Record<string, unknown>)[resource.idKey] as string | number
  const relations = await ownerRelations(ctx, registry, resource, ownerId, 'view')

  return inertiaOf(ctx).render('dashkit/form', {
    schema,
    ...(relations && { relations }),
    ...(await navProps(registry, ctx)),
  })
}

export async function handleDestroy(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = requireResource(ctx, registry)
  const record = await resource.source.find(ctx.params.id)

  if (!record) {
    return ctx.response.notFound({
      message: `Resource "${resource.name}" with id "${ctx.params.id}" not found`,
    })
  }

  if (!(await ensureAuthorized(ctx, resource, 'delete', record))) return

  await resource.source.delete(ctx.params.id)

  flashSuccess(ctx, `${resourceLabels(resource).singular} deleted`)
  return ctx.response.redirect().toPath(`${registry.prefix}/${resource.name}`)
}

export async function handleEdit(ctx: HttpContext, registry: DashkitRegistry) {
  const resource = requireResource(ctx, registry)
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
  const input = formInputFromQuery(queryString)

  const schema = await buildForm(resource, {
    operation: 'edit',
    record,
    input,
    prefix: registry.prefix,
    can: canFor(resource, ctx),
    access: accessFor(resource, ctx),
    http: ctx,
  })

  const ownerId = (record as Record<string, unknown>)[resource.idKey] as string | number
  const relations = await ownerRelations(ctx, registry, resource, ownerId, 'edit')

  return inertiaOf(ctx).render('dashkit/form', {
    schema,
    ...(relations && { relations }),
    ...(await navProps(registry, ctx)),
  })
}

export async function handleUpdate(
  ctx: HttpContext,
  registry: DashkitRegistry,
  uploads: UploadService
) {
  const resource = requireResource(ctx, registry)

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

  flashSuccess(ctx, `${resourceLabels(resource).singular} saved`)
  return ctx.response
    .redirect()
    .toPath(`${registry.prefix}/${resource.name}/${ctx.params.id}/edit`)
}
