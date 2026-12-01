import type { HttpContext } from '@adonisjs/core/http';
import type { AuthorizeHook } from './authorization.ts';
import type { NavConfig } from './define_resource.ts';
/** The mount `router.dashkit()` writes. `url()` reads `prefix` when it is called. */
interface PanelMount {
    prefix: string;
}
export interface PageContext {
    http: HttpContext;
}
export type PageQuery = Record<string, string | number | boolean | null | undefined>;
type PagePropsLoader = (ctx: PageContext) => Record<string, unknown> | Promise<Record<string, unknown>>;
export interface PageConfig {
    /** URL slug. Defaults to the kebab-case of `title`. */
    slug?: string;
    /** Nav label and heading default. Also the document title. */
    title: string;
    /** Page heading. Defaults to `title`. */
    heading?: string;
    subheading?: string;
    /** Inertia page name, resolved by the app. */
    component: string;
    /** JSON-safe props. Runs only after `access` is allowed. */
    props?: PagePropsLoader;
    nav?: NavConfig;
    /** Ability `access`, no record. Absent means allowed. */
    authorize?: AuthorizeHook;
    /**
     * Stored for a follow-up page-action endpoint. This slice does not render
     * or route them.
     */
    headerActions?: readonly unknown[];
    /** Stored for dashboard widgets (#19). Not rendered in this slice. */
    headerWidgets?: readonly unknown[];
    /** Stored for dashboard widgets (#19). Not rendered in this slice. */
    footerWidgets?: readonly unknown[];
}
export interface PageDefinition {
    kind: 'page';
    slug: string;
    title: string;
    heading: string;
    subheading?: string;
    component: string;
    props?: PagePropsLoader;
    nav?: NavConfig;
    authorize?: AuthorizeHook;
    headerActions?: readonly unknown[];
    headerWidgets?: readonly unknown[];
    footerWidgets?: readonly unknown[];
    /** Set by `DashkitRegistry.register`. Sort fallback for the merged nav. */
    registrationIndex: number;
    url(query?: PageQuery): string;
}
export declare function bindPage(page: PageDefinition, mount: PanelMount): void;
export declare function panelRoot(prefix: string): string;
export declare function panelPath(prefix: string, slug: string): string;
export declare function definePage(config: PageConfig): PageDefinition;
export {};
