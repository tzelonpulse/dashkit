import type { FilterSpec, FilterValue, TableSchema } from './types.js';
type FormSpec = Extract<FilterSpec, {
    type: 'form' | 'dateRange';
}>;
/**
 * Form-filter fields use the same resolver as resource forms. Text and
 * number commit on blur or Enter. Other fields commit on change. The URL
 * is the only stored state: local draft text is keyed by the echoed value,
 * so a visit remounts the fields from the server.
 */
export declare function FilterFormControl({ table, spec, apply, }: {
    table: TableSchema;
    spec: FormSpec;
    apply: (patch: Record<string, FilterValue | null> | 'reset') => void;
}): import("react").JSX.Element;
export {};
