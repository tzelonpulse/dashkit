import { errors } from '@vinejs/vine'
import { action, type ActionContext, type ActionDef, type ActionResult } from './actions.ts'
import type { ConfirmSpec } from './schema/types.ts'

/** First letter down so a capitalized singular reads inside a question. */
function lowerFirst(value: string): string {
  return value.charAt(0).toLowerCase() + value.slice(1)
}

function idOf(record: unknown, idKey: string): string | number {
  const id = (record as Record<string, unknown>)[idKey]
  if (typeof id === 'string' || typeof id === 'number') return id
  throw new Error(`Record is missing "${idKey}"`)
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

function requireRelation(ctx: ActionContext<unknown>) {
  if (!ctx.relation) throw new Error('Attach and detach require a many-to-many relation')
  return ctx.relation
}

function pivotAttributes(
  data: Record<string, unknown>,
  keys: string[]
): Record<string, unknown> {
  const pivot: Record<string, unknown> = {}
  for (const key of keys) {
    const value = data[key]
    if (value === undefined || value === null || value === '') continue
    pivot[key] = value
  }
  return pivot
}

function attachMessage(
  labels: { singular: string; plural: string },
  attached: number,
  skipped: number
): string {
  if (attached === 1 && skipped === 0) return `${labels.singular} attached`
  const noun = attached === 1 ? lowerFirst(labels.singular) : labels.plural
  const base = `${attached} ${noun} attached`
  return skipped > 0 ? `${base}, ${skipped} skipped` : base
}

async function executeAttach(ctx: ActionContext<unknown>): Promise<void> {
  const relation = requireRelation(ctx)
  const ids = Array.isArray(ctx.data.recordIds) ? (ctx.data.recordIds as string[]) : []
  const present = await relation.present(ids)
  const missing = ids.filter((id) => !present.has(id))
  if (missing.length > 0) {
    throw new errors.E_VALIDATION_ERROR({
      errors: [{ field: 'recordIds', message: 'Unknown or unavailable record', rule: 'exists' }],
    })
  }

  const already = await relation.attached(ids)
  const fresh = ids.filter((id) => !already.has(id))
  const pivot = pivotAttributes(ctx.data, relation.pivotKeys)
  await relation.attach(fresh.map((id) => ({ id, pivot })))
  ctx.notify.success(attachMessage(ctx.resource.labels, fresh.length, ids.length - fresh.length))
}

async function executeDetach(ctx: ActionContext<unknown>, bulk: boolean): Promise<ActionResult> {
  const relation = requireRelation(ctx)
  const targets = bulk ? (ctx.records ?? []) : ctx.record ? [ctx.record] : []
  const ids = targets.map((record) => String(idOf(record, ctx.resource.idKey)))
  await relation.detach(ids)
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

  /**
   * Header modal: one unattached record (the select is single) plus pivot
   * fields. The body contract is `recordIds[]`; a single id is wrapped
   * before Vine runs. Already-attached ids are skipped. Unknown ids, and
   * ids outside `attachQuery`, are a 422.
   */
  attach<T = any>(): ActionDef<T> {
    const def = action<T>('attach').label('Attach').ability('attach')
    def.isHeader = true
    def.handler = (ctx) => executeAttach(ctx)
    return lock(def)
  },

  detach<T = any>(): ActionDef<T> {
    const def = action<T>('detach').color('danger').ability('detach')
    def.defaultConfirm = (labels): ConfirmSpec => ({
      heading: `Detach ${lowerFirst(labels.singular)}?`,
      submit: 'Detach',
    })
    def.defaultSuccess = (labels, counts) => detachMessage(labels, counts)
    def.handler = (ctx) => executeDetach(ctx, false)
    return lock(def)
  },

  bulkDetach<T = any>(): ActionDef<T> {
    const def = action<T>('bulkDetach').label('Detach selected').color('danger').ability('detach').bulk()
    def.defaultConfirm = (labels): ConfirmSpec => ({
      heading: `Detach selected ${labels.plural}?`,
    })
    def.defaultSuccess = (labels, counts) => detachMessage(labels, counts)
    def.handler = (ctx) => executeDetach(ctx, true)
    return lock(def)
  },
}

function detachMessage(
  labels: { singular: string; plural: string },
  counts: { deleted: number; skipped: number }
): string {
  const noun = counts.deleted === 1 ? lowerFirst(labels.singular) : labels.plural
  const base = `${counts.deleted} ${noun} detached`
  return counts.skipped > 0 ? `${base}, ${counts.skipped} skipped` : base
}
