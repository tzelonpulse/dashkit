import type { HttpContext } from '@adonisjs/core/http'
import type { ActionDef } from '../actions.ts'
import type { CanFn, ResourceAbility } from '../authorization.ts'

/**
 * One rule for "may this action run on this record":
 * the ability check, then `.visible()`, then not `.hidden()`.
 * `buildForm`, `buildTable`, and `handleAction` all call this.
 */
export interface ActionAccessContext {
  /** Present when a handler built this check. Absent in request-less schema builds. */
  http?: HttpContext
  can: CanFn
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
 * Per-request memo of `can`, keyed on `(ability, recordKey)`.
 * Pass the same Map from every `canFor` call in one HttpContext so
 * `authorize` runs at most once per pair.
 */
export function memoizeCan(
  can: CanFn,
  idKey: string,
  cache: Map<string, Promise<boolean>> = new Map(),
  scope = ''
): CanFn {
  return (ability, record) => {
    const key = `${scope}\0${String(ability)}\0${recordCacheKey(record, idKey)}`
    const hit = cache.get(key)
    if (hit) return hit
    // Store the promise before it settles so a second caller in the
    // same turn shares it instead of starting another authorize.
    const pending = Promise.resolve()
      .then(() => can(ability, record))
      .then((allowed) => Boolean(allowed))
    cache.set(key, pending)
    return pending
  }
}

const ABILITY_MEMO = Symbol('dashkit.abilityMemo')

/** The Map `canFor` hangs on the request. Tests use this to share a cache. */
export function abilityMemo(ctx: HttpContext): Map<string, Promise<boolean>> {
  const host = ctx as HttpContext & { [ABILITY_MEMO]?: Map<string, Promise<boolean>> }
  return (host[ABILITY_MEMO] ??= new Map())
}

export async function isActionAllowed<T>(
  def: ActionDef<T>,
  record: T | null,
  ctx: ActionAccessContext
): Promise<boolean> {
  const ability = (def.abilityName ?? def.name) as ResourceAbility
  if (!(await ctx.can(ability, record ?? undefined))) return false
  if (def.visibleFn && !(await def.visibleFn(record as T, ctx))) return false
  if (def.hiddenFn && (await def.hiddenFn(record as T, ctx))) return false
  return true
}
