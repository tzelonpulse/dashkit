import type { TableSchema } from '../schema/table_types.ts';
import type { FormSchema } from '../schema/types.ts';
export type ActionSchema = TableSchema | FormSchema;
export declare function assertActionAvailable(schema: ActionSchema, name: string, recordId?: string | number): void;
/** Table row: the id selects the row, and `message` is the tooltip when given. */
export declare function assertActionDisabled(schema: TableSchema, name: string, recordId: string | number, message?: string): void;
/** Form: the third argument is the tooltip. A row id is not accepted. */
export declare function assertActionDisabled(schema: FormSchema, name: string, message?: string): void;
export declare function assertActionHidden(schema: ActionSchema, name: string, recordId?: string | number): void;
