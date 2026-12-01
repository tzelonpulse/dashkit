import type { LucidModel, ModelQueryBuilderContract } from '@adonisjs/lucid/types/model';
import { DateTime } from 'luxon';
import { type AggregateFn, type AggregateParams, type DataSource, type ListParams, type ManyToManyCapability, type ManyToManyOptions, type Page, type RelationLookupOptions, type RelationOption } from './types.ts';
/**
 * Postgres `timestamptz` reads an offset instant as that instant, so the
 * session TimeZone does not move the bound and the column stays bare
 * (sargable). Other dialects, including sqlite and mysql, store wall time
 * in the app zone. `timestamp without time zone` ignores the offset.
 */
export declare function formatDateRangeBound(at: DateTime, dialect: string): string;
export declare function orderByNullsLast(query: ModelQueryBuilderContract<LucidModel>, column: string, dir: 'asc' | 'desc'): void;
export interface RelationSourceConfig {
    /** Lazy to avoid circular imports between models */
    model: () => LucidModel;
    /** Model property used as the option label */
    labelColumn: string;
    /**
     * Primary key type. Defaults to `integer` (Lucid increments). A string
     * key skips the integer shape check. `_none` is reserved, so
     * `.emptyOption()` is rejected for string keys.
     */
    keyType?: 'integer' | 'string';
}
export interface LucidSourceConfig {
    /** Columns free-text search applies to */
    searchable?: string[];
    /** relation-select backing, keyed by the form field key */
    relations?: Record<string, RelationSourceConfig>;
}
/** Model query builder passed to a Lucid resource's filter callbacks. */
export type LucidQuery<M extends LucidModel = LucidModel> = ModelQueryBuilderContract<M>;
export declare class LucidSource<M extends LucidModel> implements DataSource<InstanceType<M>, LucidQuery<M>> {
    private model;
    private config;
    /** Type carrier for `QueryOf`. Not set at runtime. */
    readonly query?: LucidQuery<M>;
    readonly supportsLookupCallbacks = true;
    readonly requiresFilterQuery = true;
    readonly searchColumns: readonly string[];
    constructor(model: M, config?: LucidSourceConfig);
    list(params: ListParams): Promise<Page<InstanceType<M>>>;
    /**
     * Group, then the user's sort, then the primary key. The key is added
     * only while a group is active. `count` and `aggregate` do not call this.
     */
    private applyListOrder;
    /**
     * Boot check for one group. An unknown column throws. A preload must be
     * a relation on the model. Nothing is stored: `list` reads
     * `params.group.preload`.
     */
    assertGroup(group: {
        key: string;
        preload?: string;
    }): void;
    private assertRelation;
    /** Same search and filters as `list`, one `count('* as total')`. Ignores `group`. */
    count(params: ListParams): Promise<number>;
    /**
     * One select for every summary, on the same `prepare` query as `list`
     * and `count` (search, filters, filter callbacks, model scopes).
     * `clearOrder` drops any order, and `group` is not applied. Postgres
     * returns `sum` and `avg` as strings. `Number` coerces them.
     * An empty set is null for sum and avg, and 0 for count.
     */
    aggregate(params: AggregateParams): Promise<Record<string, number | null>>;
    /**
     * Model attribute to database column. Throws when the model has no such
     * column, including at `defineResource`, before a request.
     */
    columnName(attribute: string): string;
    /**
     * Many-to-many through `owner.related(name)`. Throws unless the model
     * relation is `manyToMany` and every pivot field is a pivot column.
     */
    manyToMany(relation: string, options?: ManyToManyOptions): ManyToManyCapability<any>;
    /** Search, filters, and filter callbacks. `list`, `count`, and `aggregate` share it. */
    private prepare;
    find(id: string | number): Promise<InstanceType<M> | null>;
    create(input: Record<string, unknown>): Promise<InstanceType<M>>;
    update(id: string | number, input: Record<string, unknown>): Promise<InstanceType<M>>;
    delete(id: string | number): Promise<void>;
    /** Search options for a relation-select or relation filter — SQL whereILike, never a join */
    options(field: string, query: string, opts?: RelationLookupOptions): Promise<RelationOption[]>;
    /** Resolve the label for the current value (build-time first paint) */
    optionLabel(field: string, value: unknown): Promise<string | null>;
    /**
     * One `whereIn` for every selected id. Rows the scope excludes are
     * absent from the map, and the caller drops those ids.
     */
    optionLabels(field: string, values: string[], opts?: RelationLookupOptions): Promise<Map<string, string> | null>;
    hasRelation(field: string): boolean;
    relationKeyType(field: string): 'integer' | 'string';
    private rowLabel;
    private relationConfig;
}
/**
 * Drivers differ. Postgres returns `sum` and `avg` as numeric strings.
 * better-sqlite3 returns numbers. `Number` covers both. Null stays null
 * for sum and avg. Count of an empty set is 0.
 */
export declare function readAggregate(value: unknown, fn: AggregateFn): number | null;
