import type { DateTime } from 'luxon';
/**
 * One side of a date-range comparison. `at` is an instant in the app
 * timezone. The source formats it. `filters.ts` does not.
 */
export interface DateRangeInstant {
    operator: '>=' | '<=' | '<';
    at: DateTime;
}
/**
 * A date-range filter with no custom `.query()`. LucidSource formats each
 * `at` for the query's dialect and compares the column. ApiSource ignores
 * this and forwards the raw `from` / `until` strings.
 */
export interface AppliedDateRange {
    column: string;
    from?: DateRangeInstant;
    until?: DateRangeInstant;
}
/**
 * A parsed filter value. A single select is a string, a multi-select is a
 * string[], and a ternary is a boolean. A form filter is a record of its
 * fields. `''` is only an echo sentinel for "the user cleared this key"
 * and is never sent to a source. A cleared form field is `''` inside the
 * record so that one field can stay cleared.
 */
export type FilterValue = string | string[] | boolean | Record<string, string | number | boolean | null>;
/**
 * The seam that keeps dashkit source-agnostic: a Resource never talks to
 * Lucid (or an API) directly — only to a DataSource. ListParams is intent;
 * each source maps what it can and ignores the rest.
 *
 * `filterQueries` carries `.query()` callbacks keyed by filter. LucidSource
 * runs each one inside its own `where` group. ApiSource ignores them.
 * A foreign key pinned by ScopedSource stays a plain filter value, with no
 * callback, so the owner scope cannot be replaced.
 *
 * `dateRanges` carries date-range filters that have no custom `.query()`.
 * A custom `.query()` wins: that key is absent here and the callback
 * receives the raw value. There is no third callback argument.
 */
export interface ListParams {
    page: number;
    perPage: number;
    sort?: {
        key: string;
        dir: 'asc' | 'desc';
    };
    /**
     * Active row group. Not folded into `sort`. `dir` defaults to `asc`.
     * `preload` is the relation for this request only, copied from the
     * group that was applied. It is not stored on the source. Lucid orders
     * by this column (nulls last), then `sort`, then the primary key, and
     * preloads `preload` when it is set. ApiSource sends `key` as its one
     * sort and ignores `sort` and `preload`. `count` and `aggregate` ignore
     * the whole group. Absent when the table is not grouped.
     */
    group?: {
        key: string;
        dir: 'asc' | 'desc';
        preload?: string;
    };
    filters?: Record<string, unknown>;
    filterQueries?: Record<string, (query: unknown, value: FilterValue) => void>;
    dateRanges?: Record<string, AppliedDateRange>;
    search?: string;
}
export type AggregateFn = 'sum' | 'avg' | 'count';
/**
 * Same constraints as `list`, with no page, perPage, or sort. Aliases are
 * generated (`a0`, `a1`, ...) and never come from user input.
 */
export type AggregateParams = Pick<ListParams, 'filters' | 'filterQueries' | 'dateRanges' | 'search'> & {
    aggregates: Array<{
        alias: string;
        fn: AggregateFn;
        column: string;
    }>;
};
export interface Page<T> {
    rows: T[];
    /** Total across the WHOLE source, not just this page */
    total: number;
    page: number;
    perPage: number;
}
export interface RelationOption {
    value: unknown;
    label: string;
}
/**
 * How many relation options a dropdown or a preload ships at once.
 * Search narrows that page; it does not raise the cap.
 */
export declare const RELATION_OPTIONS_LIMIT = 20;
/**
 * Extra arguments for `options` / `optionLabels`. LucidSource applies
 * `scope` and `label`. ApiSource ignores them and calls `/rel/:field`.
 * `scope` receives the related model's query builder.
 */
export interface RelationLookupOptions {
    scope?: (query: any) => void;
    label?: (record: any) => string;
    limit?: number;
}
/**
 * Query type of a data source. LucidSource carries its model query builder.
 * ApiSource carries the filter params object it forwards. A source that
 * does not narrow the parameter stays `unknown`.
 *
 * The conditional uses `any` only to ignore the row type. `Q` itself is the
 * source's query type, which is `unknown` when the source does not narrow it.
 */
export type QueryOf<S> = S extends DataSource<any, infer Q> ? Q : never;
/**
 * Owner-side many-to-many. The pivot lives on the owner model's relation,
 * not on a foreign key of the related row. `list` returns related rows
 * with pivot attributes in `$extras` (`pivot_<column>`). `count` is one
 * query on the pivot table. `options` is unattached rows only, via
 * `whereNotIn` against a pivot subquery. `present` is the submit-time
 * existence check (one `whereIn`, honoring `scope`). `findMany` loads the
 * attached rows for a bulk detach in one `whereIn`.
 */
export interface ManyToManyCapability<R> {
    list(ownerId: string | number, params: ListParams): Promise<Page<R>>;
    count(ownerId: string | number): Promise<number>;
    attached(ownerId: string | number, ids: string[]): Promise<Set<string>>;
    present(ownerId: string | number, ids: string[]): Promise<Set<string>>;
    options(ownerId: string | number, query: string, opts?: RelationLookupOptions): Promise<RelationOption[]>;
    attach(ownerId: string | number, rows: Array<{
        id: string;
        pivot?: Record<string, unknown>;
    }>): Promise<void>;
    detach(ownerId: string | number, ids: string[]): Promise<void>;
    findMany(ownerId: string | number, ids: string[]): Promise<R[]>;
}
/** Passed to `DataSource.manyToMany`. Lucid validates these at boot and at the request. */
export interface ManyToManyOptions {
    /** Pivot attribute names. Each one must be a Lucid `pivotColumns` entry. */
    pivotColumns?: readonly string[];
    /** Label column for the attach select and the option order. */
    recordTitle?: string;
    /** Columns the embedded table search covers. Defaults to `recordTitle`. */
    searchColumns?: readonly string[];
    /** Limits which related rows can be attached. Applied to options and `present`. */
    scope?: (query: any) => void;
}
export interface DataSource<T = Record<string, unknown>, TQuery = unknown> {
    /**
     * Type carrier for `QueryOf`. Not set and not read at runtime. LucidSource
     * fixes it to `LucidQuery`. ApiSource fixes it to its filter params object.
     */
    readonly query?: TQuery;
    list(params: ListParams): Promise<Page<T>>;
    find(id: string | number): Promise<T | null>;
    create(input: Record<string, unknown>): Promise<T>;
    update(id: string | number, input: Record<string, unknown>): Promise<T>;
    delete(id: string | number): Promise<void>;
    /**
     * Async options for relation-select fields and relation filters.
     * `opts` carries a filter's own scope and label. Sources that cannot
     * apply them ignore `opts`.
     */
    options?(field: string, query: string, opts?: RelationLookupOptions): Promise<RelationOption[]>;
    /** Resolve the display label for one current value (forms). */
    optionLabel?(field: string, value: unknown): Promise<string | null>;
    /**
     * Labels for every selected relation-filter value, in one lookup.
     * Keys are the string ids that exist in scope. Missing keys are ids
     * the caller must drop. Sources that cannot check existence omit this.
     */
    /**
     * Labels for every selected relation-filter id, in one lookup.
     * A `Map` means the source checked existence: missing keys are dropped.
     * `null` means this source cannot resolve labels. The caller keeps the
     * ids, and the client uses the label that was picked, then the raw id.
     */
    optionLabels?(field: string, values: string[], opts?: RelationLookupOptions): Promise<Map<string, string> | null>;
    /** True when this source's `relations` config has `key`. */
    hasRelation?(key: string): boolean;
    /** Primary-key type for a configured relation. Integer when omitted. */
    relationKeyType?(key: string): 'integer' | 'string';
    /**
     * The source can run `.optionsQuery()` and `.optionLabel()`. LucidSource
     * sets this. ApiSource does not. `defineResource` reads the flag instead
     * of the source's class.
     */
    supportsLookupCallbacks?: boolean;
    /**
     * Filter keys that collide with this source's own list parameters.
     * ApiSource sets `skip`, `limit`, `q`, `sort`, and `dir`.
     */
    reservedFilterKeys?: readonly string[];
    /**
     * The source falls back to `where(key, value)` when a filter has no
     * callback. That comparison cannot take an object, and a checkbox has
     * no column value of its own. LucidSource sets this. A `form()` or
     * `checkbox()` filter without `.query()` then throws when the resource
     * is defined. A `dateRange` with no `.query()` does not throw: the
     * source applies `ListParams.dateRanges`. ApiSource leaves the flag
     * unset and forwards the value. `defineResource` reads the flag. It
     * does not check the source's class.
     */
    requiresFilterQuery?: boolean;
    /**
     * Columns free-text search covers. LucidSource sets this from its config.
     * A many-to-many list uses the related source's columns.
     */
    searchColumns?: readonly string[];
    /**
     * One count for the same constraints as `list`, without the page of rows.
     * Lucid runs `count('* as total')`. Absent sources fall back to `list`.
     */
    count?(params: ListParams): Promise<number>;
    /**
     * One query for every summary, over the same constraints as `list`,
     * with no page or sort. LucidSource implements it. ApiSource does not.
     * A missing method leaves `summaries` off the table. A thrown error fails
     * the request the same way a failing `list` does.
     */
    aggregate?(params: AggregateParams): Promise<Record<string, number | null>>;
    /**
     * Database column for a model attribute. LucidSource throws when the
     * model has no such column. `defineResource` calls it for each summarized
     * column, and for each group when the source has no `assertGroup`.
     * An unknown column fails when the resource is defined. ApiSource omits it.
     */
    columnName?(attribute: string): string;
    /**
     * Boot check for one declared group. LucidSource checks the column, and
     * when `preload` is set, that the model relation exists. It stores
     * nothing: the request carries `ListParams.group.preload`. A source that
     * cannot preload omits this. `defineResource` throws if a group calls
     * `.preload()` and this method is missing.
     */
    assertGroup?(group: {
        key: string;
        preload?: string;
    }): void;
    /**
     * The source can sort by one column. While `group` is set, that key
     * replaces `sort`. ApiSource sets this. LucidSource leaves it unset
     * and orders by the group, then the user's sort, then the primary key.
     */
    groupReplacesSort?: boolean;
    /**
     * Many-to-many on this source, keyed by the owner model's relation name.
     * Sources that cannot do it omit the method, or throw a clear error.
     * ApiSource throws: it is HasMany-only.
     */
    manyToMany?(relation: string, options?: ManyToManyOptions): ManyToManyCapability<any>;
}
