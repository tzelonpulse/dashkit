import { resolveDashboard } from "../schema/dashboard_builder.js";
import { inertiaOf, navProps } from "./handler_context.js";
const EMPTY_DASHBOARD = 'Nothing is available yet.';
/**
 * GET :prefix. A registered dashboard renders `dashkit/dashboard`.
 * With none, redirect to the first nav item the user can see.
 * When that list is empty, render the dashboard with an empty message.
 * That response is not an error and not a 403.
 */
export async function handleDashboard(ctx, registry) {
    const dashboard = registry.registeredDashboard();
    if (!dashboard)
        return openPanelHome(ctx, registry);
    const [schema, nav] = await Promise.all([
        resolveDashboard(dashboard.widgets, ctx),
        navProps(registry, ctx),
    ]);
    return inertiaOf(ctx).render('dashkit/dashboard', {
        dashboard: schema,
        ...nav,
    });
}
async function openPanelHome(ctx, registry) {
    const { nav } = await navProps(registry, ctx);
    const first = nav.items[0];
    if (first)
        return ctx.response.redirect(first.url);
    const dashboard = { widgets: [], empty: EMPTY_DASHBOARD };
    return inertiaOf(ctx).render('dashkit/dashboard', { dashboard, nav });
}
