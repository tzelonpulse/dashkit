import type { HttpContext } from '@adonisjs/core/http'

/**
 * Filament's ability vocabulary, doubling as Bouncer policy method names:
 * viewAny (index + nav), view, create, update, delete — plus action names
 * (or their .ability() overrides) for custom actions.
 */
export type ResourceAbility = 'viewAny' | 'view' | 'create' | 'update' | 'delete' | (string & {})

export interface AuthorizeContext {
  http: HttpContext
  ability: ResourceAbility
  record?: unknown
}

/**
 * Normalized authorization result. `message` is set only for an explicit
 * denial reason. An empty string is not a reason.
 */
export interface AccessResult {
  allowed: boolean
  message?: string
}

/**
 * The authorization seam on a resource. Absent → everything allowed
 * (Filament's non-strict default). The server handlers are the real gate;
 * schema `abilities` and action filtering are the UI truth-telling side.
 *
 * A boolean is allow/deny with no reason. An `AccessResult` may carry the
 * policy's denial message. Callers that branch on truthiness use `CanFn`,
 * which stays a boolean — an `AccessResult` object is always truthy.
 */
export type AuthorizeHook = (
  context: AuthorizeContext
) => boolean | AccessResult | Promise<boolean | AccessResult>

interface AuthorizationResponseLike {
  authorized: boolean
  message?: string
}

interface BouncerLike {
  with(policy: unknown): {
    execute(ability: string, ...args: unknown[]): Promise<AuthorizationResponseLike>
  }
}

/**
 * One-line Bouncer integration: `authorize: bouncerPolicy(PostPolicy)`.
 * Ability names map straight onto policy methods — viewAny(user),
 * view/update/delete(user, record), create(user), actionName(user, record).
 * Structural ctx.bouncer access keeps @adonisjs/bouncer optional; a host
 * without the initialize middleware FAILS CLOSED.
 *
 * `allows()` only returns a boolean, so this calls `execute()` and reads
 * `AuthorizationResponse`. A plain `false` from the policy becomes a denial
 * with no message (Bouncer does not fill one in). Only `AuthorizationResponse.deny('…')`
 * — a non-empty `message` — is passed through, so a tooltip is never a generic
 * denial string the policy did not write.
 */
export function bouncerPolicy(policy: unknown): AuthorizeHook {
  return async ({ http, ability, record }) => {
    const bouncer = (http as HttpContext & { bouncer?: BouncerLike }).bouncer
    if (!bouncer) return { allowed: false }
    const args = record === undefined || record === null ? [] : [record]
    const response = await bouncer.with(policy).execute(ability, ...args)
    if (response.authorized) return { allowed: true }
    if (typeof response.message === 'string' && response.message !== '') {
      return { allowed: false, message: response.message }
    }
    return { allowed: false }
  }
}

/**
 * Boolean ability check threaded into schema builders and `.visible()` /
 * `.hidden()` callbacks. The return type stays `boolean` on purpose:
 * `if (await can(...))` would treat an `AccessResult` object as allowed.
 */
export type CanFn = (ability: ResourceAbility, record?: unknown) => Promise<boolean> | boolean

/** Same check as `CanFn`, including the denial message when the hook provided one. */
export type AccessFn = (ability: ResourceAbility, record?: unknown) => Promise<AccessResult>
