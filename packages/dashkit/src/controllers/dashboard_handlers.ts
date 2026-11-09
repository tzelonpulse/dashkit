import type { HttpContext } from '@adonisjs/core/http'
import type { DashkitRegistry } from '../registry.ts'
import { resolveDashboard } from '../schema/dashboard_builder.ts'
import type { DashboardSchema } from '../schema/widget_types.ts'
import { inertiaOf, navProps } from './handler_context.ts'

const EMPTY_DASHBOARD = 'Nothing is available yet.'

/**
 * GET :prefix. A registered dashboard renders `dashkit/dashboard`.
 * With none, redirect to the first nav item the user can see.
 * When that list is empty, render the dashboard with an empty message.
 * That response is not an error and not a 403.
 */
export async function handleDashboard(ctx: HttpContext, registry: DashkitRegistry) {
  const dashboard = registry.registeredDashboard()
  if (!dashboard) return openPanelHome(ctx, registry)

  const [schema, nav] = await Promise.all([
    resolveDashboard(dashboard.widgets, ctx),
    navProps(registry, ctx),
  ])

  return inertiaOf(ctx).render('dashkit/dashboard', {
    dashboard: schema,
    ...nav,
  })
}

async function openPanelHome(ctx: HttpContext, registry: DashkitRegistry) {
  const { nav } = await navProps(registry, ctx)
  const first = nav.items[0]
  if (first) return ctx.response.redirect(first.url)

  const dashboard: DashboardSchema = { widgets: [], empty: EMPTY_DASHBOARD }
  return inertiaOf(ctx).render('dashkit/dashboard', { dashboard, nav })
}
