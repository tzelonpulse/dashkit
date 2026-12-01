import type { DataSource, ListParams, ManyToManyCapability, Page, RelationLookupOptions, RelationOption } from './types.ts';
/**
 * A DataSource view of one owner's many-to-many. `list`, `find`, and
 * `count` go through the capability (pivot-aware). `create`, `update`,
 * and `delete` throw: detach removes the pivot row, never the related
 * record. Lookups delegate to the related resource's source so its
 * filters keep working.
 */
export declare class PivotScopedSource<T, TQuery = unknown> implements DataSource<T, TQuery> {
    private capability;
    private ownerId;
    private inner?;
    /** Type carrier for `QueryOf`. Not set at runtime. */
    readonly query?: TQuery;
    constructor(capability: ManyToManyCapability<T>, ownerId: string | number, inner?: DataSource<T, TQuery> | undefined);
    list(params: ListParams): Promise<Page<T>>;
    count(_params: ListParams): Promise<number>;
    find(id: string | number): Promise<T | null>;
    findMany(ids: Array<string | number>): Promise<T[]>;
    create(): Promise<T>;
    update(): Promise<T>;
    delete(): Promise<void>;
    options(field: string, query: string, opts?: RelationLookupOptions): Promise<RelationOption[]>;
    optionLabels(field: string, values: string[], opts?: RelationLookupOptions): Promise<Map<string, string> | null>;
    hasRelation(key: string): boolean;
    relationKeyType(key: string): 'integer' | 'string';
    get supportsLookupCallbacks(): boolean | undefined;
    get reservedFilterKeys(): readonly string[] | undefined;
    get requiresFilterQuery(): boolean | undefined;
    get searchColumns(): readonly string[] | undefined;
    get groupReplacesSort(): boolean | undefined;
}
