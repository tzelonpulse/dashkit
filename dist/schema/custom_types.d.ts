import type { JsonObject, JsonValue } from '../shared/json.ts';
export type { JsonObject, JsonValue };
/**
 * Public module `@tzelonpulse/dashkit/types` (`package.json` exports `./types`).
 * One interface types the server factory and the client component, so the
 * props shape cannot drift. Consumers augment this specifier, not a file path.
 *
 * ```ts
 * declare module '@tzelonpulse/dashkit/types' {
 *   interface CustomFields { color: { swatches: string[] } }
 *   interface CustomColumns { 'score-icon': Record<string, never> }
 *   interface CustomEntries { 'pillar-summary': Record<string, never> }
 * }
 * ```
 *
 * An empty interface means the app has not registered that kind yet.
 * A stub typechecks before the block is uncommented: an unknown name reads
 * as a plain JSON object. `field.custom` / `column().custom` reject an
 * unknown name once any component is declared.
 */
export interface CustomFields {
}
export interface CustomColumns {
}
export interface CustomEntries {
}
type JsonRecord = {
    [key: string]: JsonValue;
};
export type CustomComponentName<Bag> = [keyof Bag] extends [never] ? string : keyof Bag & string;
export type ComponentPropsOf<Bag, K extends string> = [keyof Bag] extends [never] ? JsonRecord : K extends keyof Bag ? Bag[K] : JsonRecord;
export type CustomFieldProps<K extends string> = {
    label: string;
    name: string;
    value: unknown;
    props: ComponentPropsOf<CustomFields, K>;
    error?: string;
    disabled?: boolean;
    onChange: (value: unknown) => void;
};
export type CustomEntryProps<K extends string> = {
    label: string;
    name: string;
    value: unknown;
    props: [keyof CustomEntries] extends [never] ? K extends keyof CustomFields ? CustomFields[K] : JsonRecord : K extends keyof CustomEntries ? CustomEntries[K] : K extends keyof CustomFields ? CustomFields[K] : JsonRecord;
};
export type CustomCellProps<K extends string> = {
    value: unknown;
    row: {
        id: string | number;
        abilities: {
            view: boolean;
            update: boolean;
            delete: boolean;
        };
        actions: string[];
    };
    column: {
        key: string;
        label: string;
        sortable: boolean;
        kind: 'custom';
        component: string;
        props: ComponentPropsOf<CustomColumns, K>;
    };
};
