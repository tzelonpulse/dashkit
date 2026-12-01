import type { AggregateParams, DataSource, ListParams, Page, RelationLookupOptions, RelationOption } from './types.ts';
/**
 * Pins a DataSource to one owner. Every read and write carries the foreign
 * key, and a row that belongs to someone else is treated as missing.
 * The inner source still decides what a filter means (a Lucid `where`, an
 * API query param).
 */
export declare class ScopedSource<T, TQuery = unknown> implements DataSource<T, TQuery> {
    private inner;
    private foreignKey;
    private ownerId;
    /** Type carrier for `QueryOf`. Not set at runtime. */
    readonly query?: TQuery;
    /**
     * Set only when the inner source implements `aggregate`. An ApiSource
     * child then still has no capability, so the table omits summaries.
     */
    aggregate?: (params: AggregateParams) => Promise<Record<string, number | null>>;
    constructor(inner: DataSource<T, TQuery>, foreignKey: string, ownerId: string | number);
    list(params: ListParams): Promise<Page<T>>;
    /**
     * Same owner scope as `list`. One count when the inner source has
     * `count`; otherwise the total from a one-row page.
     */
    count(params: ListParams): Promise<number>;
    find(id: string | number): Promise<T | null>;
    create(input: Record<string, unknown>): Promise<T>;
    update(id: string | number, input: Record<string, unknown>): Promise<T>;
    delete(id: string | number): Promise<void>;
    /**
     * Relation lookups are not owner-scoped. The filter's own `optionsQuery`
     * is the scope, and it lives on the inner source's relation config.
     */
    options(field: string, query: string, opts?: RelationLookupOptions): Promise<RelationOption[]>;
    optionLabels(field: string, values: string[], opts?: RelationLookupOptions): Promise<Map<string, string> | null>;
    hasRelation(key: string): boolean;
    relationKeyType(key: string): 'integer' | 'string';
    get supportsLookupCallbacks(): boolean | undefined;
    get reservedFilterKeys(): readonly string[] | undefined;
    get requiresFilterQuery(): boolean | undefined;
    get groupReplacesSort(): boolean | undefined;
    private scopedParams;
    /**
     * The foreign key is a plain filter. A callback or a date range on that
     * key is dropped so a child filter cannot replace the owner scope.
     * `list` and `count` pass the full list params, including `group`.
     * `aggregate` passes search, filters, `dateRanges`, and the aggregates,
     * with no page, sort, or group. Grouping does not change a total.
     */
    private withOwnerScope;
    private withOwner;
    private requireOwned;
    private belongsToOwner;
}
