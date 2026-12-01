import { createError } from '@adonisjs/core/exceptions';
import { panelPath, panelRoot } from "../define_page.js";
import { abilityMemo, memoizeAccess } from "../schema/action_access.js";
import { FieldDef, RepeaterDef, humanize } from "../fields.js";
import { buildNav } from "../schema/nav_builder.js";
export function inertiaOf(ctx) {
    return ctx.inertia;
}
/**
 * Success feedback via the standard session-flash → shared-props → toast
 * pipeline. Structural so dashkit compiles without @adonisjs/session; a
 * session-less host just gets no flash.
 */
export function flashSuccess(ctx, message) {
    flash(ctx, 'success', message);
}
/** Error toast via the same session flash the layout reads. */
export function flashError(ctx, message) {
    flash(ctx, 'error', message);
}
function flash(ctx, key, message) {
    const session = ctx
        .session;
    session?.flash(key, message);
}
/**
 * Per-request access check bound to one resource's authorize hook.
 * Memoized on the HttpContext for `(resource, ability, recordKey)`, so
 * builders and handlers in the same request share one authorize call.
 * The cached value is the normalized `AccessResult`.
 */
export function accessFor(resource, ctx) {
    return memoizeAccess((ability, record) => resource.authorize ? resource.authorize({ http: ctx, ability, record }) : true, resource.idKey, abilityMemo(ctx), resource.name);
}
/**
 * Boolean view of `accessFor`. Same memo. The return stays a boolean so
 * `if (await canFor(...)(...))` cannot treat a denial object as allowed.
 */
export function canFor(resource, ctx) {
    const access = accessFor(resource, ctx);
    return async (ability, record) => (await access(ability, record)).allowed;
}
/**
 * Page `access` check. The `page:<slug>` scope keeps the memo key off the
 * resource keys. `navProps` and `handlePage` share one call per request.
 */
function pageAccessFor(page, ctx) {
    return memoizeAccess((ability, record) => (page.authorize ? page.authorize({ http: ctx, ability, record }) : true), 'id', abilityMemo(ctx), `page:${page.slug}`);
}
/** Policy text when the denial carried one; otherwise the generic sentence. */
export function denialMessage(result, fallback) {
    if (!result.allowed && result.message)
        return result.message;
    return fallback;
}
/**
 * Enforce an ability — the REAL gate; schema abilities/action filtering are
 * only UI truth-telling. Returns false after sending the 403.
 */
export async function ensureAuthorized(ctx, resource, ability, record) {
    const result = await accessFor(resource, ctx)(ability, record);
    if (result.allowed)
        return true;
    ctx.response.forbidden({
        message: denialMessage(result, `Not authorized to ${ability} on resource "${resource.name}"`),
    });
    return false;
}
/** Page `access` gate. The 403 uses the same denial text as resources. */
export async function ensurePageAccess(ctx, page) {
    const result = await pageAccessFor(page, ctx)('access');
    if (result.allowed)
        return true;
    ctx.response.forbidden({
        message: denialMessage(result, `Not authorized to access page "${page.slug}"`),
    });
    return false;
}
const UnknownResource = createError('Unknown resource', 'E_UNKNOWN_RESOURCE', 404);
/**
 * The resource named by `:resource`. A page slug and any other unknown name
 * are Adonis's 404, not a thrown lookup error.
 */
export function requireResource(ctx, registry) {
    const name = String(ctx.params.resource);
    if (!registry.has(name))
        throw new UnknownResource();
    return registry.get(name);
}
/**
 * Nav rides every full page render; reactive partial reloads skip it.
 * Resources failing viewAny, and pages failing access, disappear entirely.
 * Access checks run together; badge closures run together inside `buildNav`.
 */
export async function navProps(registry, ctx) {
    const resources = registry.all();
    const pages = registry.pages();
    const [resourceAccess, pageAccess] = await Promise.all([
        Promise.all(resources.map(async (resource) => ({
            resource,
            allowed: (await accessFor(resource, ctx)('viewAny')).allowed,
        }))),
        Promise.all(pages.map(async (page) => ({
            page,
            allowed: (await pageAccessFor(page, ctx)('access')).allowed,
        }))),
    ]);
    const entries = [];
    for (const { resource, allowed } of resourceAccess) {
        if (!allowed)
            continue;
        entries.push({
            label: resource.nav?.label ?? humanize(resource.name),
            url: panelPath(registry.prefix, resource.name),
            nav: resource.nav,
            registrationIndex: resource.registrationIndex,
        });
    }
    for (const { page, allowed } of pageAccess) {
        if (!allowed)
            continue;
        entries.push({
            label: page.nav?.label ?? page.title,
            url: page.url(),
            nav: page.nav,
            registrationIndex: page.registrationIndex,
        });
    }
    const dashboard = registry.registeredDashboard();
    return {
        nav: await buildNav(entries, {
            brand: registry.brand,
            ...(dashboard ? { dashboardUrl: panelRoot(registry.prefix) } : {}),
        }),
    };
}
/**
 * Reactive reloads put the whole form in the query string. Relation table
 * state lives under `relation` and `rel` and must not become form input.
 */
export function formInputFromQuery(qs) {
    const input = {};
    for (const [key, value] of Object.entries(qs)) {
        if (key === 'relation' || key === 'rel')
            continue;
        input[key] = value;
    }
    return Object.keys(input).length > 0 ? input : null;
}
/** Top-level file-field keys of a resource's form (repeater rows: deferred) */
function fileFieldKeys(resource) {
    const keys = [];
    function walk(defs) {
        for (const def of defs) {
            if (def instanceof FieldDef) {
                if (def.type === 'file')
                    keys.push(def.key);
            }
            else if (!(def instanceof RepeaterDef)) {
                walk(def.children);
            }
        }
    }
    walk(resource.form());
    return keys;
}
/**
 * Promote temp tokens in the validated payload to permanent keys (§11.5).
 * Runs after validation, before persist. Returns the old keys to delete
 * once the persist succeeds (explicit replace/remove — never GC, §11.6).
 */
export async function promoteFileFields(resource, payload, uploads, existing) {
    const staleKeys = [];
    for (const key of fileFieldKeys(resource)) {
        if (!(key in payload))
            continue;
        const next = payload[key];
        const previous = existing?.[key];
        if (typeof next === 'string' && uploads.isTempToken(next)) {
            payload[key] = await uploads.promote(next, { dir: resource.name });
        }
        if (typeof previous === 'string' && previous !== '' && previous !== payload[key]) {
            staleKeys.push(previous);
        }
    }
    return staleKeys;
}
