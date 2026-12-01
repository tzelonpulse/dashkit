import { type FilterVisit } from './table_filters.js';
import type { TableSchema } from './types.js';
/**
 * Draws `meta.emptyState`. The server already chose the variant and the
 * copy. New uses `abilities.create`, which a read-only table has already
 * set to false. Clear filters is the toolbar reset with `{ search: true }`,
 * so it also drops `q`. The icon is decoration.
 */
export declare function TableEmptyState({ table, onApply }: {
    table: TableSchema;
    onApply: FilterVisit;
}): import("react").JSX.Element | null;
