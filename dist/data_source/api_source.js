import { RELATION_OPTIONS_LIMIT, } from "./types.js";
/** Query keys ApiSource already uses. A filter with one of these names cannot be forwarded. */
export const API_SOURCE_RESERVED_FILTER_KEYS = ['skip', 'limit', 'q', 'sort', 'dir'];
/**
 * Booleans are `true` / `false`. Arrays are repeated `key[]` params via
 * `append`, so a later value does not replace an earlier one.
 */
function appendFilters(url, filters) {
    for (const [key, value] of Object.entries(filters ?? {})) {
        if (value === undefined || value === null || value === '')
            continue;
        if (Array.isArray(value)) {
            appendList(url, key, value);
            continue;
        }
        if (typeof value === 'boolean') {
            url.searchParams.append(key, value ? 'true' : 'false');
            continue;
        }
        if (typeof value === 'object') {
            appendRecord(url, key, value);
            continue;
        }
        url.searchParams.append(key, String(value));
    }
}
function appendList(url, key, values) {
    for (const item of values) {
        if (item === undefined || item === null || item === '')
            continue;
        url.searchParams.append(`${key}[]`, String(item));
    }
}
function appendRecord(url, key, value) {
    for (const [field, item] of Object.entries(value)) {
        if (item === undefined || item === null || item === '')
            continue;
        const text = typeof item === 'boolean' ? (item ? 'true' : 'false') : String(item);
        url.searchParams.append(`${key}[${field}]`, text);
    }
}
export class ApiSource {
    base;
    config;
    reservedFilterKeys = API_SOURCE_RESERVED_FILTER_KEYS;
    /**
     * One sort column. A group replaces the user's sort, including a
     * hand-edited URL that sends both. Null order is whatever the upstream
     * does. This source does not add `NULLS LAST`.
     */
    groupReplacesSort = true;
    constructor(base, config = {}) {
        this.base = base;
        this.config = config;
    }
    async list(params) {
        const { page, perPage, search, filters } = params;
        const url = new URL(this.base);
        url.searchParams.set('skip', String((page - 1) * perPage));
        url.searchParams.set('limit', String(perPage));
        if (search)
            url.searchParams.set('q', search);
        // The group wins. The user's sort is not forwarded beside it.
        const sort = params.group ?? params.sort;
        if (sort) {
            url.searchParams.set('sort', sort.key);
            url.searchParams.set('dir', sort.dir);
        }
        // `.query()` callbacks are Lucid-only. Values are forwarded for the
        // upstream to interpret. defineResource rejects filter keys that collide
        // with skip, limit, q, sort, or dir.
        appendFilters(url, filters);
        const payload = await this.request(url.toString());
        return {
            rows: (payload.items ?? []),
            total: Number(payload.total ?? 0),
            page,
            perPage,
        };
    }
    async find(id) {
        try {
            return await this.request(`${this.base}/${id}`);
        }
        catch {
            return null;
        }
    }
    async create(input) {
        return this.request(this.base, { method: 'POST', body: input });
    }
    async update(id, input) {
        return this.request(`${this.base}/${id}`, { method: 'PUT', body: input });
    }
    async delete(id) {
        await this.request(`${this.base}/${id}`, { method: 'DELETE' });
    }
    /**
     * ApiSource is HasMany-only. BelongsToMany has no nested REST shape here,
     * so declaring one throws at boot instead of failing on the first attach.
     */
    manyToMany(relation) {
        throw new Error(`ApiSource does not support many-to-many ("${relation}"). ApiSource is HasMany-only.`);
    }
    /**
     * relation-select and relation-filter options. The upstream does the
     * lookup (§8.2). Scope and label callbacks are Lucid-only, so `opts`
     * is ignored on purpose.
     */
    async options(field, query, opts) {
        const limit = opts?.limit ?? RELATION_OPTIONS_LIMIT;
        const url = new URL(`${this.base}/rel/${field}`);
        if (query)
            url.searchParams.set('q', query);
        url.searchParams.set('limit', String(limit));
        const payload = await this.request(url.toString());
        const items = (payload.items ?? []);
        return items.slice(0, limit);
    }
    /**
     * One request for every selected id. `404` means the upstream has no
     * batched label route, so the caller keeps the ids.
     */
    async optionLabels(field, values, _opts) {
        if (values.length === 0)
            return new Map();
        const url = new URL(`${this.base}/rel/${field}/labels`);
        for (const id of values)
            url.searchParams.append('id', id);
        try {
            const payload = await this.request(url.toString());
            const labels = new Map();
            for (const item of (payload.items ?? [])) {
                labels.set(String(item.value), item.label);
            }
            return labels;
        }
        catch (error) {
            if (error instanceof Error && error.message.includes('responded 404'))
                return null;
            throw error;
        }
    }
    hasRelation(field) {
        return Boolean(this.config.relations?.[field]);
    }
    relationKeyType(field) {
        return this.config.relations?.[field]?.keyType ?? 'integer';
    }
    async request(url, init = {}) {
        const response = await fetch(url, {
            method: init.method ?? 'GET',
            headers: { 'content-type': 'application/json', ...this.config.headers },
            body: init.body ? JSON.stringify(init.body) : undefined,
        });
        if (!response.ok) {
            throw new Error(`ApiSource: ${init.method ?? 'GET'} ${url} responded ${response.status}`);
        }
        return response.json();
    }
}
