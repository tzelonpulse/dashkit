/**
 * Column visibility is a `{ [columnKey]: boolean }` map of show/hide, not a
 * list of hidden keys. A missing key uses the column's current default, so
 * a column that later gets `hiddenByDefault` stays hidden until the user
 * chooses it. `true` shows the column.
 */
export interface VisibilityColumn {
    key: string;
    toggleable?: {
        hiddenByDefault: boolean;
    };
}
export declare function columnVisibilityKey(panelPrefix: string, resourceSlug: string): string;
/**
 * Resolved visibility for the toggleable columns. Non-toggleable columns are
 * absent: the caller shows them. `null` raw is the default. Unparseable JSON
 * or a value that is not a boolean map also returns the defaults.
 */
export declare function columnVisibility(columns: readonly VisibilityColumn[], raw: string | null): Record<string, boolean>;
/**
 * The JSON to store after the user sets one column. `null` when that column
 * is not toggleable, so the caller leaves storage alone. A corrupt value is
 * replaced by the new choice instead of being merged.
 */
export declare function nextStoredColumnChoices(raw: string | null, columns: readonly VisibilityColumn[], columnKey: string, visible: boolean): string | null;
