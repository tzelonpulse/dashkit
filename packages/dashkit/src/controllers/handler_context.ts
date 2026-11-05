import type { HttpContext } from '@adonisjs/core/http'
import type { AccessFn, AccessResult, CanFn, ResourceAbility } from '../authorization.ts'
import type { ResourceDefinition } from '../define_resource.ts'
import { abilityMemo, memoizeAccess } from '../schema/action_access.ts'
import { FieldDef, RepeaterDef, type FormDef } from '../fields.ts'
import type { DashkitRegistry } from '../registry.ts'
import { buildNav } from '../schema/nav_builder.ts'
import type { UploadService } from '../uploads/upload_service.ts'

interface InertiaLike {
  render(component: string, props?: Record<string, unknown>): unknown
}

export function inertiaOf(ctx: HttpContext): InertiaLike {
  return (ctx as HttpContext & { inertia: InertiaLike }).inertia
}

/**
 * Success feedback via the standard session-flash → shared-props → toast
 * pipeline. Structural so dashkit compiles without @adonisjs/session; a
 * session-less host just gets no flash.
 */
export function flashSuccess(ctx: HttpContext, message: string) {
  flash(ctx, 'success', message)
}

/** Error toast via the same session flash the layout reads. */
export function flashError(ctx: HttpContext, message: string) {
  flash(ctx, 'error', message)
}

function flash(ctx: HttpContext, key: 'success' | 'error', message: string) {
  const session = (ctx as HttpContext & { session?: { flash(name: string, value: string): void } })
    .session
  session?.flash(key, message)
}

/**
 * Per-request access check bound to one resource's authorize hook.
 * Memoized on the HttpContext for `(resource, ability, recordKey)`, so
 * builders and handlers in the same request share one authorize call.
 * The cached value is the normalized `AccessResult`.
 */
export function accessFor(resource: ResourceDefinition<any>, ctx: HttpContext): AccessFn {
  return memoizeAccess(
    (ability, record) =>
      resource.authorize ? resource.authorize({ http: ctx, ability, record }) : true,
    resource.idKey,
    abilityMemo(ctx),
    resource.name
  )
}

/**
 * Boolean view of `accessFor`. Same memo. The return stays a boolean so
 * `if (await canFor(...)(...))` cannot treat a denial object as allowed.
 */
export function canFor(resource: ResourceDefinition<any>, ctx: HttpContext): CanFn {
  const access = accessFor(resource, ctx)
  return async (ability, record) => (await access(ability, record)).allowed
}

/** Policy text when the denial carried one; otherwise the generic sentence. */
export function denialMessage(result: AccessResult, fallback: string): string {
  if (!result.allowed && result.message) return result.message
  return fallback
}

/**
 * Enforce an ability — the REAL gate; schema abilities/action filtering are
 * only UI truth-telling. Returns false after sending the 403.
 */
export async function ensureAuthorized(
  ctx: HttpContext,
  resource: ResourceDefinition<any>,
  ability: ResourceAbility,
  record?: unknown
): Promise<boolean> {
  const result = await accessFor(resource, ctx)(ability, record)
  if (result.allowed) return true
  ctx.response.forbidden({
    message: denialMessage(
      result,
      `Not authorized to ${ability} on resource "${resource.name}"`
    ),
  })
  return false
}

/**
 * Nav rides every full page render; reactive partial reloads skip it.
 * Resources failing viewAny disappear from the menu entirely.
 */
export async function navProps(registry: DashkitRegistry, ctx: HttpContext) {
  const visible: ResourceDefinition<any>[] = []
  for (const resource of registry.all()) {
    if (await canFor(resource, ctx)('viewAny')) visible.push(resource)
  }
  return {
    nav: await buildNav(visible, { prefix: registry.prefix, brand: registry.brand }),
  }
}

/**
 * Reactive reloads put the whole form in the query string. Relation table
 * state lives under `relation` and `rel` and must not become form input.
 */
export function formInputFromQuery(qs: Record<string, unknown>): Record<string, unknown> | null {
  const input: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(qs)) {
    if (key === 'relation' || key === 'rel') continue
    input[key] = value
  }
  return Object.keys(input).length > 0 ? input : null
}

/** Top-level file-field keys of a resource's form (repeater rows: deferred) */
function fileFieldKeys(resource: ResourceDefinition<any>): string[] {
  const keys: string[] = []

  function walk(defs: FormDef[]) {
    for (const def of defs) {
      if (def instanceof FieldDef) {
        if (def.type === 'file') keys.push(def.key)
      } else if (!(def instanceof RepeaterDef)) {
        walk(def.children)
      }
    }
  }

  walk(resource.form())
  return keys
}

/**
 * Promote temp tokens in the validated payload to permanent keys (§11.5).
 * Runs after validation, before persist. Returns the old keys to delete
 * once the persist succeeds (explicit replace/remove — never GC, §11.6).
 */
export async function promoteFileFields(
  resource: ResourceDefinition<any>,
  payload: Record<string, unknown>,
  uploads: UploadService,
  existing?: Record<string, unknown> | null
): Promise<string[]> {
  const staleKeys: string[] = []

  for (const key of fileFieldKeys(resource)) {
    if (!(key in payload)) continue
    const next = payload[key]
    const previous = existing?.[key]

    if (typeof next === 'string' && uploads.isTempToken(next)) {
      payload[key] = await uploads.promote(next, { dir: resource.name })
    }

    if (typeof previous === 'string' && previous !== '' && previous !== payload[key]) {
      staleKeys.push(previous)
    }
  }

  return staleKeys
}
