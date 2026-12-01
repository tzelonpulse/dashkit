export type WidgetKind = 'stat';
/** A finite number, or a string. Postgres returns counts as numeric strings. */
export type WidgetState = {
    status: 'ok';
    value: number | string;
} | {
    status: 'error';
};
export interface StatWidget {
    kind: 'stat';
    key: string;
    label: string;
    description?: string;
    url?: string;
    state: WidgetState;
}
/** Chart and table widgets join this union later. The error state stays on the kind. */
export type WidgetSchema = StatWidget;
export interface DashboardSchema {
    widgets: WidgetSchema[];
    /**
     * Set when no dashboard is registered and the user can see no nav entries.
     * The page renders this sentence. The response is not an error.
     */
    empty?: string;
}
