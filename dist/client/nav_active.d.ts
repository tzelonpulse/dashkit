export interface NavActiveItem {
    url: string;
    /** Match only this path. Set on the dashboard so `/admin` is not active on `/admin/posts`. */
    exact?: boolean;
}
/** Client active state. Query strings are ignored. `exact` skips the prefix match. */
export declare function isNavItemActive(currentUrl: string, item: NavActiveItem): boolean;
