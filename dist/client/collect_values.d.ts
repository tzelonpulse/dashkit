import type { FormSchema } from '../schema/types.js';
/** Initial form state: every field's server-serialized value, keyed by field key. */
export declare function collectValues(schema: FormSchema): Record<string, unknown>;
