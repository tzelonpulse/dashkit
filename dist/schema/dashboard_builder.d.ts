import type { HttpContext } from '@adonisjs/core/http';
import type { StatWidgetDef } from '../widgets.ts';
import type { DashboardSchema } from './widget_types.ts';
/**
 * Visibility for every widget, then the visible values together.
 * A hidden widget's closure is never called. A rejection becomes
 * `{ status: 'error' }` and the message stays in the server log.
 */
export declare function resolveDashboard(widgets: readonly StatWidgetDef[], ctx: HttpContext): Promise<DashboardSchema>;
