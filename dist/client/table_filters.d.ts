import type { FilterValue, TableSchema } from './types.js';
/**
 * The one filter-query builder. Index and embedded relation tables both
 * visit with its result. `null` drops a key. `''` keeps a cleared key so a
 * default does not come back. `'reset'` drops every key, which brings
 * defaults back.
 */
export type SerializedFilter = string | string[] | Record<string, string>;
/**
 * `{ search: true }` is only for a reset, and only Clear filters passes it.
 * Reset filters omits it, so `q` stays. The visit that honors the flag
 * lives in ResourceTable.
 */
export type FilterResetOptions = {
    search: boolean;
};
export type FilterVisit = (filters: Record<string, SerializedFilter>, options?: FilterResetOptions) => void;
/**
 * The one apply path. `'reset'` clears every filter key. Pass
 * `{ search: true }` with that reset to also drop `q`. Anything else
 * ignores the second argument.
 */
export declare function applyFilters(table: TableSchema, onApply: FilterVisit): (patch: Record<string, FilterValue | null> | "reset", options?: FilterResetOptions) => void;
/** Select, multi-select, ternary, and relation controls. They all visit through `onApply`. */
export declare function FilterControls({ table, onApply, }: {
    table: TableSchema;
    onApply: FilterVisit;
}): import("react").JSX.Element | null;
/**
 * Chips come from the server. A cleared key (`''`) has no chip. Removing a
 * chip clears that filter, or one field when the chip names `removeField`.
 * Reset drops every filter param, including a chip that cannot be removed,
 * and leaves the search (`q`) in place.
 */
export declare function ActiveFilterChips({ table, onApply, }: {
    table: TableSchema;
    onApply: FilterVisit;
}): import("react").JSX.Element | null;
