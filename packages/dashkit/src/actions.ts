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
  /** Denied record actions render disabled, with the policy message as the tooltip. */
  tooltipOnDenial = false
  confirmSpec?: ConfirmSpec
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
   * Show a denied record action as disabled, with the policy message as a
   * tooltip, instead of hiding it. A denial without a message still hides
   * the action. Header actions (no record) and bulk actions stay hidden.
   */
  authorizationTooltip(): this {
    this.tooltipOnDenial = true
    return this
  }

  confirm(spec: ConfirmSpec): this {
    this.confirmSpec = spec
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
    this.handler = handler
    return this
  }
}

export function action<T = any>(name: string): ActionDef<T> {
  return new ActionDef<T>(name)
}
