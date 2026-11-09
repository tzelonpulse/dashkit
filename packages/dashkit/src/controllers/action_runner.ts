import type { HttpContext } from '@adonisjs/core/http'
import type {} from '@adonisjs/core/providers/vinejs_provider'
import {
  cancelAction,
  isActionCancelled,
  type ActionContext,
  type ActionDef,
  type ActionResult,
  type Notifier,
  type RelationActionTarget,
  type ToastSpec,
} from '../actions.ts'
import type { DataSource } from '../data_source/types.ts'
import { flashError, flashSuccess } from './handler_context.ts'

export interface PreparedAction {
  record: unknown
  records?: unknown[]
  skipped: number
}

export interface ActionRunBindings {
  source: DataSource<any>
  resource: ActionContext['resource']
  owner?: unknown
  relation?: RelationActionTarget
  /** Where a record-page delete goes. A table post still redirects back. */
  indexUrl: string
}

/**
 * Vine, hooks, the handler, then a flash and a redirect. Authorization has
 * already run. A Vine failure is not caught: the session middleware flashes
 * the error bag and redirects back. `cancel()` flashes an error and
 * redirects back. Any other throw stays a 500.
 */
export async function runPreparedAction(
  ctx: HttpContext,
  definition: ActionDef<any>,
  prepared: PreparedAction,
  bindings: ActionRunBindings
) {
  const data = await validatedData(ctx, definition)
  const bucket: { toast?: ToastSpec } = {}
  const actionContext = buildContext(ctx, prepared, bindings, data, notifier(bucket))
  const outcome = await invokeHandler(definition, actionContext)
  if (outcome.cancelled) {
    flashError(ctx, outcome.message)
    return ctx.response.redirect().back()
  }
  flashOutcome(ctx, outcome.result, bucket.toast, definition, actionContext)
  return redirectAfter(ctx, definition, bindings.indexUrl)
}

async function validatedData(
  ctx: HttpContext,
  definition: ActionDef<any>
): Promise<Record<string, unknown>> {
  if (!definition.validatorRef) return {}
  return (await ctx.request.validateUsing(definition.validatorRef as any)) as Record<string, unknown>
}

function notifier(bucket: { toast?: ToastSpec }): Notifier {
  return {
    success: (message) => {
      bucket.toast = { type: 'success', message }
    },
    info: (message) => {
      bucket.toast = { type: 'info', message }
    },
    error: (message) => {
      bucket.toast = { type: 'error', message }
    },
  }
}

function buildContext(
  ctx: HttpContext,
  prepared: PreparedAction,
  bindings: ActionRunBindings,
  data: Record<string, unknown>,
  notify: Notifier
): ActionContext<any> {
  return {
    record: prepared.record,
    records: prepared.records,
    data,
    source: bindings.source,
    notify,
    http: ctx,
    skipped: prepared.skipped,
    resource: bindings.resource,
    ...(bindings.owner !== undefined ? { owner: bindings.owner } : {}),
    ...(bindings.relation ? { relation: bindings.relation } : {}),
    cancel: cancelAction,
  }
}

async function invokeHandler(
  definition: ActionDef<any>,
  actionContext: ActionContext<any>
): Promise<{ cancelled: true; message: string } | { cancelled: false; result: ActionResult }> {
  try {
    return { cancelled: false, result: await runHandler(definition, actionContext) }
  } catch (error) {
    if (!isActionCancelled(error)) throw error
    return { cancelled: true, message: error.message }
  }
}

async function runHandler(
  definition: ActionDef<any>,
  actionContext: ActionContext<any>
): Promise<ActionResult> {
  if (!definition.handler) return {}
  await runHook(definition.beforeHook, actionContext)
  const result = (await definition.handler(actionContext)) ?? {}
  await runHook(definition.afterHook, actionContext)
  return result
}

async function runHook(
  hook: ((ctx: ActionContext<any>) => Promise<void> | void) | undefined,
  actionContext: ActionContext<any>
) {
  if (hook) await hook(actionContext)
}

function flashOutcome(
  ctx: HttpContext,
  result: ActionResult,
  collected: ToastSpec | undefined,
  definition: ActionDef<any>,
  actionContext: ActionContext
) {
  writeToast(ctx, result.toast ?? collected ?? successToast(definition, actionContext))
}

function writeToast(ctx: HttpContext, toast: ToastSpec | undefined) {
  if (!toast) return
  if (toast.type === 'error') flashError(ctx, toast.message)
  else flashSuccess(ctx, toast.message)
}

function redirectAfter(ctx: HttpContext, definition: ActionDef<any>, indexUrl: string) {
  if (leavesRecordPage(definition, ctx)) return ctx.response.redirect().toPath(indexUrl)
  return ctx.response.redirect().back()
}

function leavesRecordPage(definition: ActionDef<any>, ctx: HttpContext): boolean {
  return definition.redirectsToIndexFromRecord && ctx.request.input('context') !== 'table'
}

function successToast(definition: ActionDef<any>, ctx: ActionContext): ToastSpec | undefined {
  const message = successMessage(definition, ctx)
  if (message === undefined) return undefined
  return { type: 'success', message }
}

function successMessage(definition: ActionDef<any>, ctx: ActionContext): string | undefined {
  const custom = customSuccess(definition, ctx)
  if (custom !== undefined) return custom
  if (!definition.defaultSuccess) return undefined
  return definition.defaultSuccess(ctx.resource.labels, {
    deleted: deletedCount(ctx),
    skipped: ctx.skipped,
  })
}

function customSuccess(definition: ActionDef<any>, ctx: ActionContext): string | undefined {
  if (definition.successText === undefined) return undefined
  if (typeof definition.successText === 'function') return definition.successText(ctx)
  return definition.successText
}

function deletedCount(ctx: ActionContext): number {
  if (ctx.records) return ctx.records.length
  if (ctx.record) return 1
  return 0
}
