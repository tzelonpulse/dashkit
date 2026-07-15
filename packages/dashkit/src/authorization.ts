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
 * The authorization seam on a resource. Absent → everything allowed
 * (Filament's non-strict default). The server handlers are the real gate;
 * schema `abilities` and action filtering are the UI truth-telling side.
 */
export type AuthorizeHook = (context: AuthorizeContext) => boolean | Promise<boolean>

interface BouncerLike {
  with(policy: unknown): {
    allows(ability: string, ...args: unknown[]): Promise<boolean>
  }
}

/**
 * One-line Bouncer integration: `authorize: bouncerPolicy(PostPolicy)`.
 * Ability names map straight onto policy methods — viewAny(user),
 * view/update/delete(user, record), create(user), actionName(user, record).
 * Structural ctx.bouncer access keeps @adonisjs/bouncer optional; a host
 * without the initialize middleware FAILS CLOSED.
 */
export function bouncerPolicy(policy: unknown): AuthorizeHook {
  return async ({ http, ability, record }) => {
    const bouncer = (http as HttpContext & { bouncer?: BouncerLike }).bouncer
    if (!bouncer) return false
    const args = record === undefined || record === null ? [] : [record]
    return bouncer.with(policy).allows(ability, ...args)
  }
}

/** ability-check callback threaded into the schema builders */
export type CanFn = (ability: ResourceAbility, record?: unknown) => Promise<boolean> | boolean
