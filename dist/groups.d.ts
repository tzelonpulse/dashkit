import type { DataSource } from './data_source/types.ts';
/**
 * One way to group an index table. `titleFrom` runs on the server over the
 * row already loaded for the page. It is synchronous and returns a string.
 * It does not run a query. A foreign key's related row has to be preloaded
 * with `.preload(relation)` so the title can read it.
 */
export declare class GroupDef {
    readonly key: string;
    labelText?: string;
    /** Relation name Lucid preloads while this group is active. */
    preloadRelation?: string;
    private titleFromFn?;
    constructor(key: string);
    label(label: string): this;
    /**
     * Title for a non-null group value. Sync plain text, like `.state()`.
     * A null value is always titled "None" and does not call this function.
     */
    titleFrom(fn: (row: any) => string): this;
    /**
     * Lucid relation to preload with the page. The model must declare it.
     * `defineResource` checks that on a source that implements `assertGroup`.
     * The name is copied onto the list request. It is not stored on the source.
     */
    preload(relation: string): this;
    /** Header label. Falls back to the humanized key. */
    labelFor(): string;
    /** "None" for a null value. Otherwise `titleFrom`, or the value itself. */
    titleFor(row: unknown, value: string | null): string;
}
export declare function group(key: string): GroupDef;
/**
 * The group column's value, as a string or null. Dates and numbers become
 * strings here so the client can compare group identity with `===` on both
 * dialects. A boolean column maps `true`/`false`, `1`/`0`, and the strings
 * `"true"`/`"false"`/`"1"`/`"0"` to `"true"` or `"false"`. A null or
 * undefined cell is the "None" group.
 */
export declare function groupValue(raw: unknown, options?: {
    boolean?: boolean;
}): string | null;
export interface AppliedGroup {
    def: GroupDef;
    dir: 'asc' | 'desc';
}
/**
 * Unknown keys are dropped. Anything other than `desc` is ascending,
 * including a missing or unrecognized direction. Neither case is an error.
 */
export declare function appliedGroup(defs: readonly GroupDef[], requested: {
    key: string;
    dir: string;
} | null | undefined): AppliedGroup | null;
/**
 * Boot checks. Column keys starting with `__` are reserved for row payload
 * fields such as `__group`. A Lucid source maps the group key through
 * `assertGroup` (column plus optional preload). The check stores nothing.
 * Any other source with `columnName` uses that. A preload on a source that
 * cannot preload throws.
 */
export declare function assertResourceGroups(resourceName: string, columns: readonly {
    key: string;
}[], groups: readonly GroupDef[] | undefined, source: Pick<DataSource, 'columnName' | 'assertGroup'>): void;
