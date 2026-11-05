import { action, type ActionContext, type ActionDef, type ActionResult } from './actions.ts'
import type { ConfirmSpec } from './schema/types.ts'

/** First letter down so a capitalized singular reads inside a question. */
function lowerFirst(value: string): string {
  return value.charAt(0).toLowerCase() + value.slice(1)
}

function idOf(record: unknown, idKey: string): string | number {
  const id = (record as Record<string, unknown>)[idKey]
  if (typeof id === 'string' || typeof id === 'number') return id
  throw new Error(`Cannot delete a record without "${idKey}"`)
}

/**
 * The client says where the button was. A table refresh keeps filters,
 * page, and an embedded owner page. Anything else, including a call that
 * omits context, redirects a record action. Bulk without context still
 * refreshes, which is what a selection bar does.
 */
function navigationFor(ctx: ActionContext<unknown>, bulk: boolean): ActionResult {
  const surface = ctx.http.request.input('context')
  const onTable = surface === 'table' || (surface !== 'record' && bulk)
  if (onTable) return { refresh: true }
  return { redirect: ctx.resource.indexUrl }
}

async function executeDelete<T>(ctx: ActionContext<T>, bulk: boolean): Promise<ActionResult> {
  const targets = bulk ? (ctx.records ?? []) : ctx.record ? [ctx.record] : []
  for (const record of targets) {
    await ctx.source.delete(idOf(record, ctx.resource.idKey))
  }
  return navigationFor(ctx, bulk)
}

function lock<T>(def: ActionDef<T>): ActionDef<T> {
  def.handlerLocked = true
  return def
}

/**
 * Prebuilt deletes are ordinary `ActionDef`s. The handler only deletes.
 * `handleAction` runs `.before()` and `.after()`. `.run()` throws.
 */
export const actions = {
  delete<T = any>(): ActionDef<T> {
    const def = action<T>('delete')
      .color('danger')
      .ability('delete')
      .authorizationTooltip()
      .redirectToIndexFromRecord()
    def.defaultConfirm = (labels): ConfirmSpec => ({
      heading: `Delete ${lowerFirst(labels.singular)}?`,
      body: 'This cannot be undone.',
      submit: 'Delete',
    })
    def.defaultSuccess = (labels) => `${labels.singular} deleted`
    def.handler = (ctx) => executeDelete(ctx, false)
    return lock(def)
  },

  bulkDelete<T = any>(): ActionDef<T> {
    const def = action<T>('bulkDelete')
      .label('Delete selected')
      .color('danger')
      .ability('delete')
      .bulk()
      .authorizationTooltip()
    def.defaultConfirm = (labels): ConfirmSpec => ({
      heading: `Delete selected ${labels.plural}?`,
    })
    def.defaultSuccess = (labels, counts) => {
      const noun = counts.deleted === 1 ? lowerFirst(labels.singular) : labels.plural
      const base = `${counts.deleted} ${noun} deleted`
      return counts.skipped > 0 ? `${base}, ${counts.skipped} skipped` : base
    }
    def.handler = (ctx) => executeDelete(ctx, true)
    return lock(def)
  },
}
