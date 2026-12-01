export interface NavItem {
    label: string;
    url: string;
    group?: string;
    /** Server-computed each render (e.g. a pending count) */
    badge?: string | number;
    /**
     * Active only when the path equals `url`. The dashboard item sets this
     * so `/admin` does not stay highlighted on `/admin/posts`.
     */
    exact?: boolean;
}
export interface NavSchema {
    brand: string;
    items: NavItem[];
}
