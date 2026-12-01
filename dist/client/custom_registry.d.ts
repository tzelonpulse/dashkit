import type { ComponentType } from 'react';
import type { CustomCellProps, CustomColumns, CustomEntries, CustomEntryProps, CustomFieldProps, CustomFields } from '@tzelonpulse/dashkit/types';
/**
 * Call once in the app entry, before `createInertiaApp`. There is no React
 * context and no per-render merge. The same component again is a no-op.
 * A different component under the same name throws.
 */
export declare function registerDashkit(components: {
    fields?: {
        [K in keyof CustomFields]?: ComponentType<CustomFieldProps<K & string>>;
    };
    columns?: {
        [K in keyof CustomColumns]?: ComponentType<CustomCellProps<K & string>>;
    };
    entries?: {
        [K in keyof CustomEntries]?: ComponentType<CustomEntryProps<K & string>>;
    };
}): void;
export declare function resolveField(component: string): ComponentType<CustomFieldProps<string>> | undefined;
export declare function resolveEntry(component: string): ComponentType<CustomEntryProps<string>> | undefined;
export declare function resolveCell(component: string): ComponentType<CustomCellProps<string>> | undefined;
