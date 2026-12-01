import type { HttpContext } from '@adonisjs/core/http';
import type { AccessFn, AccessResult, CanFn, ResourceAbility } from '../authorization.ts';
import { type PageDefinition } from '../define_page.ts';
import type { ResourceDefinition } from '../define_resource.ts';
import type { DashkitRegistry } from '../registry.ts';
import type { UploadService } from '../uploads/upload_service.ts';
interface InertiaLike {
    render(component: string, props?: Record<string, unknown>): unknown;
}
export declare function inertiaOf(ctx: HttpContext): InertiaLike;
/**
 * Success feedback via the standard session-flash → shared-props → toast
 * pipeline. Structural so dashkit compiles without @adonisjs/session; a
 * session-less host just gets no flash.
 */
export declare function flashSuccess(ctx: HttpContext, message: string): void;
/** Error toast via the same session flash the layout reads. */
export declare function flashError(ctx: HttpContext, message: string): void;
/**
 * Per-request access check bound to one resource's authorize hook.
 * Memoized on the HttpContext for `(resource, ability, recordKey)`, so
 * builders and handlers in the same request share one authorize call.
 * The cached value is the normalized `AccessResult`.
 */
export declare function accessFor(resource: ResourceDefinition<any>, ctx: HttpContext): AccessFn;
/**
 * Boolean view of `accessFor`. Same memo. The return stays a boolean so
 * `if (await canFor(...)(...))` cannot treat a denial object as allowed.
 */
export declare function canFor(resource: ResourceDefinition<any>, ctx: HttpContext): CanFn;
/** Policy text when the denial carried one; otherwise the generic sentence. */
export declare function denialMessage(result: AccessResult, fallback: string): string;
/**
 * Enforce an ability — the REAL gate; schema abilities/action filtering are
 * only UI truth-telling. Returns false after sending the 403.
 */
export declare function ensureAuthorized(ctx: HttpContext, resource: ResourceDefinition<any>, ability: ResourceAbility, record?: unknown): Promise<boolean>;
/** Page `access` gate. The 403 uses the same denial text as resources. */
export declare function ensurePageAccess(ctx: HttpContext, page: PageDefinition): Promise<boolean>;
/**
 * The resource named by `:resource`. A page slug and any other unknown name
 * are Adonis's 404, not a thrown lookup error.
 */
export declare function requireResource(ctx: HttpContext, registry: DashkitRegistry): ResourceDefinition<any>;
/**
 * Nav rides every full page render; reactive partial reloads skip it.
 * Resources failing viewAny, and pages failing access, disappear entirely.
 * Access checks run together; badge closures run together inside `buildNav`.
 */
export declare function navProps(registry: DashkitRegistry, ctx: HttpContext): Promise<{
    nav: import("../index.ts").NavSchema;
}>;
/**
 * Reactive reloads put the whole form in the query string. Relation table
 * state lives under `relation` and `rel` and must not become form input.
 */
export declare function formInputFromQuery(qs: Record<string, unknown>): Record<string, unknown> | null;
/**
 * Promote temp tokens in the validated payload to permanent keys (§11.5).
 * Runs after validation, before persist. Returns the old keys to delete
 * once the persist succeeds (explicit replace/remove — never GC, §11.6).
 */
export declare function promoteFileFields(resource: ResourceDefinition<any>, payload: Record<string, unknown>, uploads: UploadService, existing?: Record<string, unknown> | null): Promise<string[]>;
export {};
