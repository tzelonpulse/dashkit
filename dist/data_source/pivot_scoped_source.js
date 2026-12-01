/**
 * A DataSource view of one owner's many-to-many. `list`, `find`, and
 * `count` go through the capability (pivot-aware). `create`, `update`,
 * and `delete` throw: detach removes the pivot row, never the related
 * record. Lookups delegate to the related resource's source so its
 * filters keep working.
 */
export class PivotScopedSource {
    capability;
    ownerId;
    inner;
    constructor(capability, ownerId, inner) {
        this.capability = capability;
        this.ownerId = ownerId;
        this.inner = inner;
    }
    list(params) {
        return this.capability.list(this.ownerId, params);
    }
    count(_params) {
        return this.capability.count(this.ownerId);
    }
    async find(id) {
        const rows = await this.capability.findMany(this.ownerId, [String(id)]);
        return rows[0] ?? null;
    }
    findMany(ids) {
        return this.capability.findMany(this.ownerId, ids.map((id) => String(id)));
    }
    create() {
        return Promise.reject(new Error(PIVOT_WRITE));
    }
    update() {
        return Promise.reject(new Error(PIVOT_WRITE));
    }
    delete() {
        return Promise.reject(new Error(PIVOT_WRITE));
    }
    options(field, query, opts) {
        if (!this.inner?.options) {
            return Promise.reject(new Error('PivotScopedSource: inner source does not implement options()'));
        }
        return this.inner.options(field, query, opts);
    }
    optionLabels(field, values, opts) {
        if (!this.inner?.optionLabels)
            return Promise.resolve(null);
        return this.inner.optionLabels(field, values, opts);
    }
    hasRelation(key) {
        return this.inner?.hasRelation?.(key) ?? false;
    }
    relationKeyType(key) {
        return this.inner?.relationKeyType?.(key) ?? 'integer';
    }
    get supportsLookupCallbacks() {
        return this.inner?.supportsLookupCallbacks;
    }
    get reservedFilterKeys() {
        return this.inner?.reservedFilterKeys;
    }
    get requiresFilterQuery() {
        return this.inner?.requiresFilterQuery;
    }
    get searchColumns() {
        return this.inner?.searchColumns;
    }
    get groupReplacesSort() {
        return this.inner?.groupReplacesSort;
    }
}
const PIVOT_WRITE = 'PivotScopedSource does not create, update, or delete related records. Use attach or detach.';
