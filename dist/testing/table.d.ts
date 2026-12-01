import type { TableSchema } from '../schema/table_types.ts';
export declare function assertTableHasColumns(table: TableSchema, keys: readonly string[], options?: {
    exact?: boolean;
}): void;
/**
 * Each partial matches `row.values` by subset. `id` selects the row and is
 * not compared to a cell. Without `id`, any row may match.
 */
export declare function assertRowsInclude(table: TableSchema, partials: ReadonlyArray<Record<string, unknown>>): void;
