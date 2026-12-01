import type { TableSchema } from './types.js';
/**
 * The one table renderer. The index page uses it full-size; a relation
 * manager embeds it (`embedded`) under the owner form.
 */
export declare function ResourceTable({ table, embedded, }: {
    table: TableSchema;
    embedded?: boolean;
}): import("react").JSX.Element;
