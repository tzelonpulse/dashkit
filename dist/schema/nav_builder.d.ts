import type { NavConfig } from '../define_resource.ts';
import type { NavSchema } from './nav_types.ts';
/** One sidebar candidate. `navProps` builds these from resources and pages. */
export interface NavEntry {
    label: string;
    url: string;
    nav?: NavConfig;
    registrationIndex: number;
}
export interface BuildNavOptions {
    brand: string;
    /** When set, a Dashboard item is pinned first and matches only this URL. */
    dashboardUrl?: string;
}
export declare function buildNav(entries: NavEntry[], options: BuildNavOptions): Promise<NavSchema>;
