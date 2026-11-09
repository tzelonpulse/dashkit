import type { HttpContext } from '@adonisjs/core/http'
import type { CanFn } from './authorization.ts'
import type { DataSource } from './data_source/types.ts'
import type { FormDef } from './fields.ts'
import type { IntrospectableValidator } from './schema/hints.ts'
import type { ActionColor, ConfirmSpec, ToastSpec } from './schema/types.ts'
import { normalizeValidator } from './validator.ts'

/**
 * Server-side visibility for one record. Runs against the raw record
 * (before the transformer) and is never serialized to the client.
 * `http` is set by the handlers. Schema builds that have no request
 * (unit tests) omit it; a closure that reads `ctx.http` belongs on a
 * path that passed one.
 */
export type VisibleFn<T> = (
  record: T,
  ctx: { http?: HttpContext; can: CanFn }
) => boolean | Promise<boolean>

export type { ActionColor, ConfirmSpec, ToastSpec }

export interface ActionResult {
  refresh?: boolean
  redirect?: string
  download?: string
  toast?: ToastSpec
}

/** Returns toast instructions to the client — not a server-side logger */
export interface Notifier {
  success(message: string): void
  info(message: string): void
  error(message: string): void
}

/**
 * The many-to-many the action is running against. Present for
 * `actions.attach()`, `actions.detach()`, and `actions.bulkDetach()`.
 * `present` is the unattached-only re-check (unknown ids and rows outside
 * `attachQuery` are absent). `attached` is the skip set.
 */
export interface RelationActionTarget {
  name: string
  pivotKeys: string[]
  attached(ids: string[]): Promise<Set<string>>
  present(ids: string[]): Promise<Set<string>>
  attach(rows: Array<{ id: string; pivot?: Record<string, unknown> }>): Promise<void>
  detach(ids: string[]): Promise<void>
}

export interface ActionContext<T = Record<string, unknown>> {
  /** null for header/bulk actions */
  record: T | null
  /** present for bulk actions — already filtered to authorized records */
  records?: T[]
  /** validated modal-form input (empty object when the action has no form) */
  data: Record<string, unknown>
  source: DataSource<T>
  notify: Notifier
  http: HttpContext
  /** The owner record, set for relation-scoped attach and detach. */
  owner?: unknown
  /** Set when the action runs on a many-to-many manager. */
  relation?: RelationActionTarget
  /**
   * Records the bulk authorization check skipped. 0 for a record action.
   * Set before the handler runs, so a toast can mention it.
   */
  skipped: number
  /**
   * The resource this action belongs to. `labels.singular` is capitalized
   * for the start of a sentence ("Post"). `labels.plural` is lowercase
   * ("posts"). `indexUrl` uses the registry prefix.
   */
  resource: {
    name: string
    labels: { singular: string; plural: string }
    idKey: string
    indexUrl: string
  }
  /**
   * Stop the action. `handleAction` turns this into a 200 with an error
   * toast. Nothing after the call runs. Any other throw stays a 500.
   */
  cancel(message?: string): never
}

/** How many records a prebuilt delete removed, and how many it skipped. */
interface ActionCounts {
  deleted: number
  skipped: number
}

/**
 * `before` called `cancel()`. Not a failure: the handler turns it into
 * an error toast and leaves every other exception alone.
 */
class ActionCancelledError extends Error {
  constructor(message?: string) {
    super(message && message.length > 0 ? message : 'Action cancelled')
    this.name = 'ActionCancelledError'
  }
}

export function isActionCancelled(error: unknown): error is ActionCancelledError {
  return error instanceof ActionCancelledError
}

export function cancelAction(message?: string): never {
  throw new ActionCancelledError(message)
}

export type ActionHandler<T> = (
  context: ActionContext<T>
) => Promise<ActionResult | void> | ActionResult | void

export class ActionDef<T = any> {
  labelText?: string
  colorValue: ActionColor = 'default'
  abilityName?: string
  visibleFn?: VisibleFn<T>
  hiddenFn?: VisibleFn<T>
  isBulk = false
  /** Header action: no row. `actions.attach()` sets this. */
  isHeader = false
  /** Denied record actions render disabled, with the policy message as the tooltip. */
  tooltipOnDenial = false
  /** Set by a prebuilt factory. `.run()` throws so the built-in handler stays. */
  handlerLocked = false
  /**
   * From a record page, redirect to the resource index instead of back.
   * Set by `actions.delete()`. A custom action named `delete` does not
   * get this, and another action can opt in.
   */
  redirectsToIndexFromRecord = false
  /** Merged over `defaultConfirm` when the action has one, otherwise the confirm itself. */
  confirmOverride?: Partial<ConfirmSpec>
  /** Copy that needs the resource labels. Resolved in `buildActionSpec`. */
  defaultConfirm?: (labels: { singular: string; plural: string }) => ConfirmSpec
  /** Toast copy. Resolved in `handleAction` when nothing else set a toast. */
  defaultSuccess?: (labels: { singular: string; plural: string }, counts: ActionCounts) => string
  successText?: string | ((ctx: ActionContext<T>) => string)
  beforeHook?: (ctx: ActionContext<T>) => Promise<void> | void
  afterHook?: (ctx: ActionContext<T>) => Promise<void> | void
  formDefs?: FormDef[]
  fillFn?: (context: { record: T }) => Record<string, unknown>
  validatorRef?: IntrospectableValidator
  handler?: ActionHandler<T>

  constructor(readonly name: string) {}

  label(label: string): this {
    this.labelText = label
    return this
  }

  color(color: ActionColor): this {
    this.colorValue = color
    return this
  }

  /** Ability checked for this action; defaults to the action name */
  ability(name: string): this {
    this.abilityName = name
    return this
  }

  /**
   * Extra allow condition, checked with the ability on the index, the
   * form page, and again when the action runs. Both `.visible()` and
   * `.hidden()` must pass when both are set.
   */
  visible(fn: VisibleFn<T>): this {
    this.visibleFn = fn
    return this
  }

  /** Inverse of `.visible()`. The action is allowed only when this returns false. */
  hidden(fn: VisibleFn<T>): this {
    this.hiddenFn = fn
    return this
  }

  /** Operates on a selection: handler receives records (recordIds[] in the body) */
  bulk(): this {
    this.isBulk = true
    return this
  }

  /**
   * After a successful run from a record page, redirect to the resource
   * index. A table post still redirects back.
   */
  // fallow-ignore-next-line unused-class-member -- public fluent method; actions.delete() calls it
  redirectToIndexFromRecord(): this {
    this.redirectsToIndexFromRecord = true
    return this
  }

  /**
   * Show a denied record action as disabled, with the policy message as a
   * tooltip, instead of hiding it. A denial without a message still hides
   * the action. Header actions (no record) and bulk actions stay hidden.
   */
  authorizationTooltip(): this {
    this.tooltipOnDenial = true
    return this
  }

  /**
   * Confirm copy. Merges into a previous `.confirm()` and, for a prebuilt
   * action, into the label-aware defaults. A heading-only or body-only
   * call keeps the other lines.
   */
  confirm(spec: Partial<ConfirmSpec>): this {
    this.confirmOverride = { ...this.confirmOverride, ...spec }
    return this
  }

  /**
   * Replaces the prebuilt success toast. A string is used as-is. A function
   * receives the action context, including `skipped` and `resource.labels`.
   */
  // fallow-ignore-next-line unused-class-member -- public fluent method; resources call it
  successNotification(message: string | ((ctx: ActionContext<T>) => string)): this {
    this.successText = message
    return this
  }

  /** Runs once before the handler. For bulk delete, once around the whole set. */
  // fallow-ignore-next-line unused-class-member -- public fluent method; resources call it
  before(fn: (ctx: ActionContext<T>) => Promise<void> | void): this {
    this.beforeHook = fn
    return this
  }

  /** Runs once after a successful handler. Skipped when `before` cancels or throws. */
  // fallow-ignore-next-line unused-class-member -- public fluent method; resources call it
  after(fn: (ctx: ActionContext<T>) => Promise<void> | void): this {
    this.afterHook = fn
    return this
  }

  /** Modal form — reuses the same field schema system as resource forms */
  form(defs: FormDef[]): this {
    this.formDefs = defs
    return this
  }

  /** Initial modal-form values, computed from the record server-side */
  fill(fn: (context: { record: T }) => Record<string, unknown>): this {
    this.fillFn = fn
    return this
  }

  /** Per-action VineJS validator — server stays the validation authority.
   *  Accepts a raw schema or a pre-compiled validator. */
  validate(validator: IntrospectableValidator): this {
    this.validatorRef = normalizeValidator(validator)
    return this
  }

  run(handler: ActionHandler<T>): this {
    if (this.handlerLocked) {
      throw new Error(
        `Action "${this.name}" is prebuilt; use .before()/.after() instead of .run()`
      )
    }
    this.handler = handler
    return this
  }
}

export function action<T = any>(name: string): ActionDef<T> {
  return new ActionDef<T>(name)
}
