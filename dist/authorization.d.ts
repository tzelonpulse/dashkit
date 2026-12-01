import type { HttpContext } from '@adonisjs/core/http';
/**
 * Filament's ability vocabulary, doubling as Bouncer policy method names:
 * viewAny (index + nav), view, create, update, delete — plus action names
 * (or their .ability() overrides) for custom actions.
 */
export type ResourceAbility = 'viewAny' | 'view' | 'create' | 'update' | 'delete' | (string & {});
export interface AuthorizeContext {
    http: HttpContext;
    ability: ResourceAbility;
    record?: unknown;
    /**
     * Policy arguments after `record`. Detach passes the related row, so
     * the policy method is `detach(user, owner, related)`.
     */
    args?: unknown[];
}
/**
 * Normalized authorization result. `message` is set only for an explicit
 * denial reason. An empty string is not a reason.
 */
export interface AccessResult {
    allowed: boolean;
    message?: string;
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
export type AuthorizeHook = (context: AuthorizeContext) => boolean | AccessResult | Promise<boolean | AccessResult>;
export declare function bouncerPolicy(policy: unknown): AuthorizeHook;
/**
 * How `attach` / `detach` should be authorized.
 * `defined` — the policy class has the method.
 * `missing` — `bouncerPolicy` was given a class without it, so callers use `update`.
 * `custom` — a plain hook, no hook, or a lazy importer. Callers use the ability name.
 */
export declare function policyMethod(hook: AuthorizeHook | undefined, ability: string): 'defined' | 'missing' | 'custom';
/**
 * Boolean ability check threaded into schema builders and `.visible()` /
 * `.hidden()` callbacks. The return type stays `boolean` on purpose:
 * `if (await can(...))` would treat an `AccessResult` object as allowed.
 */
export type CanFn = (ability: ResourceAbility, record?: unknown) => Promise<boolean> | boolean;
/** Same check as `CanFn`, including the denial message when the hook provided one. */
export type AccessFn = (ability: ResourceAbility, record?: unknown) => Promise<AccessResult>;
