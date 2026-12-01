import type { HttpContext } from '@adonisjs/core/http';
import type { ActionDef } from '../actions.ts';
import type { AccessFn, AccessResult, CanFn, ResourceAbility } from '../authorization.ts';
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
export type ActionAccess = {
    state: 'allowed';
} | {
    state: 'hidden';
} | {
    state: 'disabled';
    message: string;
};
export interface ActionAccessContext {
    /** Present when a handler built this check. Absent in request-less schema builds. */
    http?: HttpContext;
    can: CanFn;
    access: AccessFn;
}
/**
 * Normalize a hook return once. A boolean has no message. An empty
 * `message` is the same as no message, so it cannot become a tooltip.
 */
export declare function toAccessResult(value: boolean | AccessResult | null | undefined): AccessResult;
type AccessResolver = (ability: ResourceAbility, record?: unknown) => boolean | AccessResult | Promise<boolean | AccessResult>;
/**
 * Per-request memo of the normalized access result, keyed on
 * `(ability, recordKey)`. Pass the same Map from every `accessFor` /
 * `canFor` call in one HttpContext so `authorize` runs at most once per pair.
 * `toAccessResult` runs inside the memo, so `can` and `access` share one entry.
 */
export declare function memoizeAccess(resolve: AccessResolver, idKey: string, cache?: Map<string, Promise<AccessResult>>, scope?: string): AccessFn;
/** The Map `accessFor` hangs on the request. Tests use this to share a cache. */
export declare function abilityMemo(ctx: HttpContext): Map<string, Promise<AccessResult>>;
export declare function resolveActionAccess<T>(def: ActionDef<T>, record: T | null, ctx: ActionAccessContext): Promise<ActionAccess>;
export {};
