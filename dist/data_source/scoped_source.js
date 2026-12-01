/**
 * Pins a DataSource to one owner. Every read and write carries the foreign
 * key, and a row that belongs to someone else is treated as missing.
 * The inner source still decides what a filter means (a Lucid `where`, an
 * API query param).
 */
export class ScopedSource {
    inner;
    foreignKey;
    ownerId;
    /**
     * Set only when the inner source implements `aggregate`. An ApiSource
     * child then still has no capability, so the table omits summaries.
     */
    aggregate;
    constructor(inner, foreignKey, ownerId) {
        this.inner = inner;
        this.foreignKey = foreignKey;
        this.ownerId = ownerId;
        if (inner.aggregate) {
            const aggregate = inner.aggregate.bind(inner);
            this.aggregate = (params) => aggregate(this.withOwnerScope(params));
        }
    }
    list(params) {
        return this.inner.list(this.scopedParams(params));
    }
    /**
     * Same owner scope as `list`. One count when the inner source has
     * `count`; otherwise the total from a one-row page.
     */
    async count(params) {
        const next = this.scopedParams(params);
        if (this.inner.count)
            return this.inner.count(next);
        const page = await this.inner.list({ ...next, page: 1, perPage: 1 });
        return page.total;
    }
    async find(id) {
        const row = await this.inner.find(id);
        if (!row || !this.belongsToOwner(row))
            return null;
        return row;
    }
    create(input) {
        return this.inner.create(this.withOwner(input));
    }
    async update(id, input) {
        await this.requireOwned(id);
        return this.inner.update(id, this.withOwner(input));
    }
    async delete(id) {
        await this.requireOwned(id);
        await this.inner.delete(id);
    }
    /**
     * Relation lookups are not owner-scoped. The filter's own `optionsQuery`
     * is the scope, and it lives on the inner source's relation config.
     */
    options(field, query, opts) {
        if (!this.inner.options) {
            return Promise.reject(new Error('ScopedSource: inner source does not implement options()'));
        }
        return this.inner.options(field, query, opts);
    }
    optionLabels(field, values, opts) {
        if (!this.inner.optionLabels)
            return Promise.resolve(null);
        return this.inner.optionLabels(field, values, opts);
    }
    hasRelation(key) {
        return this.inner.hasRelation?.(key) ?? false;
    }
    relationKeyType(key) {
        return this.inner.relationKeyType?.(key) ?? 'integer';
    }
    get supportsLookupCallbacks() {
        return this.inner.supportsLookupCallbacks;
    }
    get reservedFilterKeys() {
        return this.inner.reservedFilterKeys;
    }
    get requiresFilterQuery() {
        return this.inner.requiresFilterQuery;
    }
    get groupReplacesSort() {
        return this.inner.groupReplacesSort;
    }
    scopedParams(params) {
        return this.withOwnerScope(params);
    }
    /**
     * The foreign key is a plain filter. A callback or a date range on that
     * key is dropped so a child filter cannot replace the owner scope.
     * `list` and `count` pass the full list params, including `group`.
     * `aggregate` passes search, filters, `dateRanges`, and the aggregates,
     * with no page, sort, or group. Grouping does not change a total.
     */
    withOwnerScope(params) {
        const filterQueries = params.filterQueries ? { ...params.filterQueries } : undefined;
        if (filterQueries)
            delete filterQueries[this.foreignKey];
        const dateRanges = params.dateRanges ? { ...params.dateRanges } : undefined;
        if (dateRanges)
            delete dateRanges[this.foreignKey];
        const next = {
            ...params,
            filters: { ...params.filters, [this.foreignKey]: this.ownerId },
        };
        if (filterQueries && Object.keys(filterQueries).length > 0)
            next.filterQueries = filterQueries;
        else
            delete next.filterQueries;
        if (dateRanges && Object.keys(dateRanges).length > 0)
            next.dateRanges = dateRanges;
        else
            delete next.dateRanges;
        return next;
    }
    withOwner(input) {
        return { ...input, [this.foreignKey]: this.ownerId };
    }
    async requireOwned(id) {
        const row = await this.find(id);
        if (!row)
            throw new Error(`ScopedSource: record "${id}" is outside this relation`);
        return row;
    }
    belongsToOwner(row) {
        const value = row[this.foreignKey];
        return value !== undefined && value !== null && String(value) === String(this.ownerId);
    }
}
