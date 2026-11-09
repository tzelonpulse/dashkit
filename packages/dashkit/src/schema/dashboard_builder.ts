import type { HttpContext } from '@adonisjs/core/http'
import type { StatWidgetDef } from '../widgets.ts'
import type { DashboardSchema, StatWidget, WidgetState } from './widget_types.ts'

/**
 * Visibility for every widget, then the visible values together.
 * A hidden widget's closure is never called. A rejection becomes
 * `{ status: 'error' }` and the message stays in the server log.
 */
export async function resolveDashboard(
  widgets: readonly StatWidgetDef[],
  ctx: HttpContext
): Promise<DashboardSchema> {
  const visibility = await Promise.all(widgets.map((widget) => showWidget(widget, ctx)))
  const visible = widgets.filter((_, index) => visibility[index])
  const settled = await Promise.allSettled(visible.map((widget) => readValue(widget, ctx)))
  return {
    widgets: settled.map((result, index) => toStat(visible[index], result, ctx)),
  }
}

async function showWidget(widget: StatWidgetDef, ctx: HttpContext): Promise<boolean> {
  const visible = widget.visibleFn()
  if (!visible) return true
  try {
    return (await visible(ctx)) === true
  } catch (err) {
    logFailure(ctx, widget.id(), err, 'Dashkit widget visibility failed')
    return false
  }
}

async function readValue(widget: StatWidgetDef, ctx: HttpContext): Promise<number | string> {
  const value = await withTimeout(invoke(widget, ctx), widget.timeoutMs(), widget.id())
  if (typeof value === 'number') {
    if (Number.isFinite(value)) return value
    throw new Error(`Widget "${widget.id()}" returned a non-finite number`)
  }
  if (typeof value === 'string') return value
  throw new Error(`Widget "${widget.id()}" returned ${valueKind(value)}`)
}

function invoke(widget: StatWidgetDef, ctx: HttpContext): Promise<unknown> {
  return Promise.resolve().then(() => widget.value(ctx))
}

function toStat(
  widget: StatWidgetDef,
  result: PromiseSettledResult<number | string>,
  ctx: HttpContext
): StatWidget {
  const description = widget.descriptionText()
  const url = widget.href()
  return {
    kind: widget.kind,
    key: widget.id(),
    label: widget.label,
    ...(description !== undefined ? { description } : {}),
    ...(url !== undefined ? { url } : {}),
    state:
      result.status === 'fulfilled' ? okState(result.value) : errorState(ctx, widget, result.reason),
  }
}

function okState(value: number | string): WidgetState {
  return { status: 'ok', value }
}

function errorState(ctx: HttpContext, widget: StatWidgetDef, err: unknown): WidgetState {
  logFailure(ctx, widget.id(), err, 'Dashkit widget failed')
  return { status: 'error' }
}

function logFailure(ctx: HttpContext, key: string, err: unknown, message: string): void {
  ctx.logger.error({ err, widget: key }, message)
}

function valueKind(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'an array'
  return `a ${typeof value}`
}

function withTimeout(work: Promise<unknown>, ms: number, key: string): Promise<unknown> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Widget "${key}" timed out after ${ms}ms`))
    }, ms)
  })
  // The original closure may reject after the timeout already won.
  void work.then(
    () => undefined,
    () => undefined
  )
  return Promise.race([work, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer)
  })
}
