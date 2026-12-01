import type { FormSchema } from '../schema/types.ts';
export declare function assertFormHasField(schema: FormSchema, key: string): void;
/** The field exists and its server-computed `visible` is true. */
export declare function assertFieldVisible(schema: FormSchema, key: string): void;
