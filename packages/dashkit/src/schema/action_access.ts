import type { HttpContext } from '@adonisjs/core/http'
import type { ActionDef } from '../actions.ts'
import type { AccessFn, AccessResult, CanFn, ResourceAbility } from '../authorization.ts'

/**
 * One rule for where an action lands, shared by the table, the record
 * page, and `handleAction`:
 *
 * 1. `.visible()` false or `.hidden()` true → hidden, whatever the policy says.
 *    These run before the ability check so a hidden action never becomes disabled.
 * 2. Ability allowed → allowed.
 * 3. Denied with a message, on a record action that called `.authorizationTooltip()` → disabled.
 * 4. Any other denial → hidden.
 *
 * Header actions (`record` null) and bulk actions stop at hidden. The tooltip
 * flag only changes rendering; the handler still rejects anything that is not allowed.
 */
export type ActionAccess =
  | { state: 'allowed' }
  | { state: 'hidden' }
  | { state: 'disabled'; message: string }

export interface ActionAccessContext {
  /** Present when a handler built this check. Absent in request-less schema builds. */
  http?: HttpContext
  can: CanFn
  access: AccessFn
}

const identity = new WeakMap<object, string>()
let anonymousRecords = 0

/**
 * Stable key for one record inside a request. Real ids collapse two
 * copies of the same row (a second `find()`); a record with no id is
 * keyed by object identity so unrelated rows never share a memo hit.
 */
export function recordCacheKey(record: unknown, idKey: string): string {
  if (record === undefined || record === null) return ''
  if (typeof record === 'object') {
    const id = (record as Record<string, unknown>)[idKey]
    if (typeof id === 'string' || typeof id === 'number') return String(id)
    const existing = identity.get(record)
    if (existing) return existing
    const key = `anon:${++anonymousRecords}`
    identity.set(record, key)
    return key
  }
  return `raw:${String(record)}`
}

/**
 * Normalize a hook return once. A boolean has no message. An empty
 * `message` is the same as no message, so it cannot become a tooltip.
 */
export function toAccessResult(value: boolean | AccessResult | null | undefined): AccessResult {
  if (value === true) return { allowed: true }
  if (value === false || value == null || typeof value !== 'object') return { allowed: false }
  const allowed = value.allowed === true
  if (!allowed && typeof value.message === 'string' && value.message !== '') {
    return { allowed: false, message: value.message }
  }
  return { allowed }
}

type AccessResolver = (
  ability: ResourceAbility,
  record?: unknown
) => boolean | AccessResult | Promise<boolean | AccessResult>

/**
 * Per-request memo of the normalized access result, keyed on
 * `(ability, recordKey)`. Pass the same Map from every `accessFor` /
 * `canFor` call in one HttpContext so `authorize` runs at most once per pair.
 * `toAccessResult` runs inside the memo, so `can` and `access` share one entry.
 */
export function memoizeAccess(
  resolve: AccessResolver,
  idKey: string,
  cache: Map<string, Promise<AccessResult>> = new Map(),
  scope = ''
): AccessFn {
  return (ability, record) => {
    const key = `${scope}\0${String(ability)}\0${recordCacheKey(record, idKey)}`
    const hit = cache.get(key)
    if (hit) return hit
    // Store the promise before it settles so a second caller in the
    // same turn shares it instead of starting another authorize.
    const pending = Promise.resolve()
      .then(() => resolve(ability, record))
      .then((result) => toAccessResult(result))
    cache.set(key, pending)
    return pending
  }
}

const ABILITY_MEMO = Symbol('dashkit.abilityMemo')

/** The Map `accessFor` hangs on the request. Tests use this to share a cache. */
export function abilityMemo(ctx: HttpContext): Map<string, Promise<AccessResult>> {
  const host = ctx as HttpContext & { [ABILITY_MEMO]?: Map<string, Promise<AccessResult>> }
  return (host[ABILITY_MEMO] ??= new Map())
}

export async function resolveActionAccess<T>(
  def: ActionDef<T>,
  record: T | null,
  ctx: ActionAccessContext
): Promise<ActionAccess> {
  if (def.visibleFn && !(await def.visibleFn(record as T, { http: ctx.http, can: ctx.can }))) {
    return { state: 'hidden' }
  }
  if (def.hiddenFn && (await def.hiddenFn(record as T, { http: ctx.http, can: ctx.can }))) {
    return { state: 'hidden' }
  }

  const ability = (def.abilityName ?? def.name) as ResourceAbility
  const result = await ctx.access(ability, record ?? undefined)
  if (result.allowed) return { state: 'allowed' }

  // Header actions have no record. Bulk actions authorize per selected record
  // at run time and stay hidden here — this slice only disables record actions.
  if (record == null || def.isBulk) return { state: 'hidden' }
  if (result.message && def.tooltipOnDenial) {
    return { state: 'disabled', message: result.message }
  }
  return { state: 'hidden' }
}
