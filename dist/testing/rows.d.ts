import type { TableRow, TableSchema } from '../schema/table_types.ts';
export declare function rowIds(table: TableSchema): Array<string | number>;
export declare function rowById(table: TableSchema, id: string | number): TableRow;
