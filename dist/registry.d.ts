import type { ResourceDefinition } from './define_resource.ts';
import { type PageDefinition } from './define_page.ts';
import { type WidgetDef } from './widgets.ts';
export declare class DashkitRegistry {
    #private;
    /** URL prefix dashkit routes are mounted under; set by router.dashkit() */
    prefix: string;
    /** Panel title shown in the nav; set by router.dashkit() */
    brand: string;
    register(entries: Array<ResourceDefinition<any> | PageDefinition>): void;
    get(name: string): ResourceDefinition<any>;
    has(name: string): boolean;
    all(): ResourceDefinition<any>[];
    /** `undefined` when no page uses this slug. */
    page(slug: string): PageDefinition | undefined;
    pages(): PageDefinition[];
    /**
     * The one panel dashboard. A second call throws. It does not take a
     * registration index: the nav item is pinned, not sorted.
     */
    dashboard(widgets: readonly WidgetDef[]): void;
    /** `undefined` when `dashboard()` has not been called. */
    registeredDashboard(): {
        widgets: readonly WidgetDef[];
    } | undefined;
    /**
     * Drops the registered dashboard so a later `dashboard()` can replace it,
     * and so `GET :prefix` falls back to the first visible nav item.
     */
    clearDashboard(): void;
}
