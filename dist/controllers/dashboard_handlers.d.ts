import type { HttpContext } from '@adonisjs/core/http';
import type { DashkitRegistry } from '../registry.ts';
/**
 * GET :prefix. A registered dashboard renders `dashkit/dashboard`.
 * With none, redirect to the first nav item the user can see.
 * When that list is empty, render the dashboard with an empty message.
 * That response is not an error and not a 403.
 */
export declare function handleDashboard(ctx: HttpContext, registry: DashkitRegistry): Promise<unknown>;
