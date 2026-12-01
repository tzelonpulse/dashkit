import { type DataSource, type FilterValue, type ListParams, type Page, type RelationLookupOptions, type RelationOption } from './types.ts';
/** Query keys ApiSource already uses. A filter with one of these names cannot be forwarded. */
export declare const API_SOURCE_RESERVED_FILTER_KEYS: readonly ["skip", "limit", "q", "sort", "dir"];
/**
 * Filter params ApiSource forwards on the query string. There is no query
 * builder: a callback receives this object.
 */
export type ApiFilterQuery = Record<string, FilterValue>;
/**
 * API-backed DataSource — same contract as LucidSource, different guts (§2.5.3).
 *
 * Upstream REST conventions (what apps expose, e.g. api-example):
 *   GET    base?skip&limit&q&sort&dir  → { items: T[], total: number }
 *   GET    base/:id                    → T          (404 → find() returns null)
 *   POST   base                        → T
 *   PUT    base/:id                    → T
 *   DELETE base/:id
 *   GET    base/rel/:field?q           → { items: [{ value, label }] }
 *
 * Relation filters forward their values, including the reserved `_none`
 * token (`authorId=_none` or `authorId[]=_none`). `options` still calls
 * `/rel/:field` and ignores scope and label callbacks — those are Lucid-only.
 *
 * Real cross-dataset pagination: `total` comes from the upstream, so the
 * table paginates the WHOLE source — the thing Sushi-style emulation broke.
 */
export interface ApiRelationConfig {
    /** Primary key type. Defaults to integer. `_none` is reserved. */
    keyType?: 'integer' | 'string';
}
export interface ApiSourceConfig {
    /** Extra headers on every request (auth tokens etc.) */
    headers?: Record<string, string>;
    /**
     * Keys the upstream `GET base/rel/:field` endpoint can look up.
     * A relation filter whose key is missing here fails at defineResource.
     */
    relations?: Record<string, ApiRelationConfig>;
}
export declare class ApiSource implements DataSource<Record<string, unknown>, ApiFilterQuery> {
    private base;
    private config;
    /** Type carrier for `QueryOf`. Not set at runtime. */
    readonly query?: ApiFilterQuery;
    readonly reservedFilterKeys: readonly ["skip", "limit", "q", "sort", "dir"];
    /**
     * One sort column. A group replaces the user's sort, including a
     * hand-edited URL that sends both. Null order is whatever the upstream
     * does. This source does not add `NULLS LAST`.
     */
    readonly groupReplacesSort = true;
    constructor(base: string, config?: ApiSourceConfig);
    list(params: ListParams): Promise<Page<Record<string, unknown>>>;
    find(id: string | number): Promise<Record<string, unknown> | null>;
    create(input: Record<string, unknown>): Promise<Record<string, unknown>>;
    update(id: string | number, input: Record<string, unknown>): Promise<Record<string, unknown>>;
    delete(id: string | number): Promise<void>;
    /**
     * ApiSource is HasMany-only. BelongsToMany has no nested REST shape here,
     * so declaring one throws at boot instead of failing on the first attach.
     */
    manyToMany(relation: string): never;
    /**
     * relation-select and relation-filter options. The upstream does the
     * lookup (§8.2). Scope and label callbacks are Lucid-only, so `opts`
     * is ignored on purpose.
     */
    options(field: string, query: string, opts?: RelationLookupOptions): Promise<RelationOption[]>;
    /**
     * One request for every selected id. `404` means the upstream has no
     * batched label route, so the caller keeps the ids.
     */
    optionLabels(field: string, values: string[], _opts?: RelationLookupOptions): Promise<Map<string, string> | null>;
    hasRelation(field: string): boolean;
    relationKeyType(field: string): 'integer' | 'string';
    private request;
}
