import { DateTime } from 'luxon';
import { RELATION_OPTIONS_LIMIT, } from "./types.js";
/**
 * Each callback runs inside its own grouped `where`, so an `orWhere` in the
 * callback cannot escape and combine with search, the owner scope, or
 * another filter. Keys without a callback use `where` for scalars and
 * booleans, and `whereIn` for arrays.
 */
function applySearch(query, search, columns) {
    if (!search || columns.length === 0)
        return;
    query.where((builder) => {
        for (const column of columns)
            builder.orWhereILike(column, `%${search}%`);
    });
}
/**
 * Postgres `timestamptz` reads an offset instant as that instant, so the
 * session TimeZone does not move the bound and the column stays bare
 * (sargable). Other dialects, including sqlite and mysql, store wall time
 * in the app zone. `timestamp without time zone` ignores the offset.
 */
export function formatDateRangeBound(at, dialect) {
    if (dialect === 'postgres') {
        const iso = at.toUTC().toISO();
        if (iso)
            return iso;
        throw new Error('LucidSource: date range bound is not a valid instant.');
    }
    return at.toFormat('yyyy-MM-dd HH:mm:ss');
}
/**
 * Postgres puts nulls last on ASC and first on DESC. SQLite does the
 * opposite. The "None" group is last in both directions on every dialect,
 * so this never uses the engine default.
 *
 * The column is bound with `??` and is never interpolated. `dir` is only
 * the two literals `asc` and `desc`.
 */
const NULLS_LAST_DIALECTS = new Set(['postgres', 'better-sqlite3', 'sqlite3', 'libsql']);
const MYSQL_DIALECTS = new Set(['mysql', 'mysql2']);
export function orderByNullsLast(query, column, dir) {
    const name = query.client.dialect.name;
    if (NULLS_LAST_DIALECTS.has(name)) {
        query.orderByRaw(dir === 'desc' ? '?? desc nulls last' : '?? asc nulls last', [column]);
        return;
    }
    // A boolean null check sorts 0 before 1, so nulls stay last in both directions.
    if (MYSQL_DIALECTS.has(name)) {
        query.orderByRaw('?? is null', [column]);
        query.orderBy(column, dir);
        return;
    }
    throw new Error(`LucidSource: grouping isn't supported on dialect "${name}".`);
}
function applyDateRange(query, range) {
    if (!range.from && !range.until)
        return;
    const dialect = query.client.dialect.name;
    query.where((sub) => {
        if (range.from) {
            sub.where(range.column, range.from.operator, formatDateRangeBound(range.from.at, dialect));
        }
        if (range.until) {
            sub.where(range.column, range.until.operator, formatDateRangeBound(range.until.at, dialect));
        }
    });
}
function applyOneFilter(query, key, value, filterQueries, dateRanges) {
    const callback = filterQueries?.[key];
    if (callback) {
        query.where((sub) => {
            callback(sub, value);
        });
        return;
    }
    const range = dateRanges?.[key];
    if (range) {
        applyDateRange(query, range);
        return;
    }
    if (Array.isArray(value)) {
        query.whereIn(key, value);
        return;
    }
    if (typeof value === 'object') {
        throw new Error(`LucidSource: filter "${key}" has an object value and no .query(). Form filters need a callback.`);
    }
    query.where(key, value);
}
function applyFilters(query, filters, filterQueries, dateRanges) {
    if (!filters)
        return;
    for (const [key, value] of Object.entries(filters)) {
        if (value === undefined || value === null || value === '')
            continue;
        if (Array.isArray(value) && value.length === 0)
            continue;
        applyOneFilter(query, key, value, filterQueries, dateRanges);
    }
}
/**
 * VineJS validators emit JS Date instances; Lucid dateTime columns expect
 * luxon DateTime. The source owns this impedance match so neither the
 * validator nor the schema layer has to care.
 */
function coerceDates(input) {
    const coerced = {};
    for (const [key, value] of Object.entries(input)) {
        coerced[key] = value instanceof Date ? DateTime.fromJSDate(value) : value;
    }
    return coerced;
}
export class LucidSource {
    model;
    config;
    supportsLookupCallbacks = true;
    requiresFilterQuery = true;
    searchColumns;
    constructor(model, config = {}) {
        this.model = model;
        this.config = config;
        this.searchColumns = config.searchable ?? [];
    }
    async list(params) {
        const { page, perPage } = params;
        const query = this.prepare(params);
        this.applyListOrder(query, params);
        const result = await query.paginate(page, perPage);
        return {
            rows: result.all(),
            total: result.total,
            page,
            perPage,
        };
    }
    /**
     * Group, then the user's sort, then the primary key. The key is added
     * only while a group is active. `count` and `aggregate` do not call this.
     */
    applyListOrder(query, params) {
        const group = params.group;
        if (group) {
            orderByNullsLast(query, this.columnName(group.key), group.dir);
            // The relation name is on this request. The query type only names this model's relations.
            if (group.preload)
                query.preload(group.preload);
        }
        if (params.sort)
            query.orderBy(params.sort.key, params.sort.dir);
        if (group)
            query.orderBy(this.columnName(this.model.primaryKey), 'asc');
    }
    /**
     * Boot check for one group. An unknown column throws. A preload must be
     * a relation on the model. Nothing is stored: `list` reads
     * `params.group.preload`.
     */
    // fallow-ignore-next-line unused-class-member -- called from defineResource through DataSource.assertGroup
    assertGroup(group) {
        this.columnName(group.key);
        if (!group.preload)
            return;
        this.assertRelation(group.preload, group.key);
    }
    assertRelation(relation, groupKey) {
        try {
            this.model.$getRelation(relation);
        }
        catch {
            throw new Error(`LucidSource: "${this.model.name}" has no relation "${relation}" for group "${groupKey}". Declare it on the model.`);
        }
    }
    /** Same search and filters as `list`, one `count('* as total')`. Ignores `group`. */
    async count(params) {
        const [row] = await this.prepare(params).count('* as total');
        return Number(row?.$extras?.total ?? 0);
    }
    /**
     * One select for every summary, on the same `prepare` query as `list`
     * and `count` (search, filters, filter callbacks, model scopes).
     * `clearOrder` drops any order, and `group` is not applied. Postgres
     * returns `sum` and `avg` as strings. `Number` coerces them.
     * An empty set is null for sum and avg, and 0 for count.
     */
    async aggregate(params) {
        const query = this.prepare(params).clearSelect().clearOrder();
        for (const aggregate of params.aggregates) {
            const column = this.columnName(aggregate.column);
            applyAggregate(query, aggregate.fn, column, aggregate.alias);
        }
        const [row] = await query;
        const extras = row?.$extras ?? {};
        const values = {};
        for (const aggregate of params.aggregates) {
            values[aggregate.alias] = readAggregate(extras[aggregate.alias], aggregate.fn);
        }
        return values;
    }
    /**
     * Model attribute to database column. Throws when the model has no such
     * column, including at `defineResource`, before a request.
     */
    columnName(attribute) {
        if (!this.model.$hasColumn(attribute)) {
            throw new Error(`LucidSource: "${this.model.name}" has no column "${attribute}".`);
        }
        const column = this.model.$getColumn(attribute);
        if (!column) {
            throw new Error(`LucidSource: "${this.model.name}" has no column "${attribute}".`);
        }
        return column.columnName;
    }
    /**
     * Many-to-many through `owner.related(name)`. Throws unless the model
     * relation is `manyToMany` and every pivot field is a pivot column.
     */
    manyToMany(relation, options = {}) {
        return new LucidManyToMany(this.model, relation, options);
    }
    /** Search, filters, and filter callbacks. `list`, `count`, and `aggregate` share it. */
    prepare(params) {
        const query = this.model.query();
        applySearch(query, params.search, this.searchColumns);
        applyFilters(query, params.filters, params.filterQueries, params.dateRanges);
        return query;
    }
    async find(id) {
        const row = await this.model.find(id);
        return row;
    }
    async create(input) {
        const row = await this.model.create(coerceDates(input));
        return row;
    }
    async update(id, input) {
        const row = await this.model.findOrFail(id);
        row.merge(coerceDates(input));
        await row.save();
        return row;
    }
    async delete(id) {
        const row = await this.model.findOrFail(id);
        await row.delete();
    }
    /** Search options for a relation-select or relation filter — SQL whereILike, never a join */
    async options(field, query, opts) {
        const relation = this.relationConfig(field);
        const relatedModel = relation.model();
        // `.if()` treats a function as the condition and calls it with no
        // arguments, so a scope callback has to be applied directly.
        const builder = relatedModel.query();
        if (opts?.scope)
            opts.scope(builder);
        const rows = await builder
            .if(query, (inner) => inner.whereILike(relation.labelColumn, `%${query}%`))
            .orderBy(relation.labelColumn, 'asc')
            .limit(opts?.limit ?? RELATION_OPTIONS_LIMIT);
        return rows.map((row) => ({
            value: row.$primaryKeyValue,
            label: this.rowLabel(row, relation, opts?.label),
        }));
    }
    /** Resolve the label for the current value (build-time first paint) */
    async optionLabel(field, value) {
        const relation = this.relationConfig(field);
        const row = await relation.model().find(value);
        if (!row)
            return null;
        return this.rowLabel(row, relation);
    }
    /**
     * One `whereIn` for every selected id. Rows the scope excludes are
     * absent from the map, and the caller drops those ids.
     */
    async optionLabels(field, values, opts) {
        const labels = new Map();
        if (values.length === 0)
            return labels;
        const relation = this.relationConfig(field);
        const relatedModel = relation.model();
        const ids = (relation.keyType ?? 'integer') === 'integer' ? values.map((value) => Number(value)) : values;
        const builder = relatedModel.query().whereIn(relatedModel.primaryKey, ids);
        if (opts?.scope)
            opts.scope(builder);
        const rows = await builder;
        for (const row of rows) {
            const id = row.$primaryKeyValue;
            if (id === null || id === undefined)
                continue;
            labels.set(String(id), this.rowLabel(row, relation, opts?.label));
        }
        return labels;
    }
    hasRelation(field) {
        return Boolean(this.config.relations?.[field]);
    }
    relationKeyType(field) {
        return this.config.relations?.[field]?.keyType ?? 'integer';
    }
    rowLabel(row, relation, label) {
        if (label)
            return label(row);
        const record = row;
        return String(record[relation.labelColumn] ?? row.$primaryKeyValue ?? '');
    }
    relationConfig(field) {
        const relation = this.config.relations?.[field];
        if (!relation) {
            throw new Error(`LucidSource: no relation configured for field "${field}". Add it to the source's relations config.`);
        }
        return relation;
    }
}
function applyAggregate(query, fn, column, alias) {
    if (fn === 'sum')
        query.sum(column, alias);
    else if (fn === 'avg')
        query.avg(column, alias);
    else
        query.count(column, alias);
}
/**
 * Drivers differ. Postgres returns `sum` and `avg` as numeric strings.
 * better-sqlite3 returns numbers. `Number` covers both. Null stays null
 * for sum and avg. Count of an empty set is 0.
 */
export function readAggregate(value, fn) {
    if (value === null || value === undefined)
        return fn === 'count' ? 0 : null;
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
        throw new Error(`LucidSource: ${fn} returned ${JSON.stringify(value)}, which is not a number.`);
    }
    return numeric;
}
function coerceIds(ids) {
    return ids.map((id) => (/^\d+$/.test(id) ? Number(id) : id));
}
function countTotal(rows) {
    const first = Array.isArray(rows) ? rows[0] : rows;
    if (!first || typeof first !== 'object')
        return 0;
    const record = first;
    return Number(record.$extras?.total ?? record.total ?? 0);
}
/**
 * One Lucid `manyToMany` relation. Every read goes through
 * `owner.related(name)`, so pivot columns land in `$extras`. The count
 * query touches only the pivot table.
 */
class LucidManyToMany {
    model;
    name;
    relation;
    recordTitle;
    searchColumns;
    scope;
    constructor(model, name, options) {
        this.model = model;
        this.name = name;
        this.relation = manyToManyRelation(model, name);
        // Pivot table and foreign keys are assigned in the relation's own boot,
        // which `related()` does lazily. Count and the unattached subquery read
        // them directly, so boot here.
        this.relation.boot();
        const pivotColumns = options.pivotColumns ?? [];
        for (const key of pivotColumns) {
            if (!this.relation.pivotColumns.includes(key)) {
                throw new Error(`LucidSource: pivot field "${key}" is not a pivot column on relation "${name}".`);
            }
        }
        if (!options.recordTitle) {
            throw new Error(`LucidSource: manyToMany("${name}") requires recordTitle.`);
        }
        this.recordTitle = options.recordTitle;
        this.searchColumns =
            options.searchColumns && options.searchColumns.length > 0
                ? options.searchColumns
                : [options.recordTitle];
        this.scope = options.scope;
    }
    async list(ownerId, params) {
        const owner = await this.model.find(ownerId);
        if (!owner)
            return { rows: [], total: 0, page: params.page, perPage: params.perPage };
        const query = manyClient(owner, this.name).query();
        applySearch(query, params.search, this.searchColumns);
        applyFilters(query, params.filters, params.filterQueries, params.dateRanges);
        if (params.sort)
            query.orderBy(params.sort.key, params.sort.dir);
        const result = await query.paginate(params.page, params.perPage);
        return { rows: result.all(), total: result.total, page: params.page, perPage: params.perPage };
    }
    async count(ownerId) {
        const rows = await this.model
            .query()
            .client.query()
            .from(this.relation.pivotTable)
            .where(this.relation.pivotForeignKey, ownerId)
            .count('* as total');
        return countTotal(rows);
    }
    async attached(ownerId, ids) {
        const found = new Set();
        if (ids.length === 0)
            return found;
        const rows = await this.model
            .query()
            .client.query()
            .from(this.relation.pivotTable)
            .where(this.relation.pivotForeignKey, ownerId)
            .whereIn(this.relation.pivotRelatedForeignKey, coerceIds(ids))
            .select(this.relation.pivotRelatedForeignKey);
        for (const row of rows) {
            const value = row[this.relation.pivotRelatedForeignKey];
            if (value !== undefined && value !== null)
                found.add(String(value));
        }
        return found;
    }
    async present(_ownerId, ids) {
        const found = new Set();
        if (ids.length === 0)
            return found;
        const related = this.relation.relatedModel();
        const query = related.query().whereIn(related.primaryKey, coerceIds(ids));
        if (this.scope)
            this.scope(query);
        const rows = await query.select(related.primaryKey);
        for (const row of rows) {
            const id = row.$primaryKeyValue;
            if (id !== null && id !== undefined)
                found.add(String(id));
        }
        return found;
    }
    async options(ownerId, q, opts) {
        const related = this.relation.relatedModel();
        const subquery = this.model
            .query()
            .client.query()
            .from(this.relation.pivotTable)
            .select(this.relation.pivotRelatedForeignKey)
            .where(this.relation.pivotForeignKey, ownerId);
        const builder = related.query().whereNotIn(related.primaryKey, subquery);
        if (this.scope)
            this.scope(builder);
        if (opts?.scope)
            opts.scope(builder);
        if (q)
            builder.whereILike(this.recordTitle, `%${q}%`);
        const rows = await builder
            .orderBy(this.recordTitle, 'asc')
            .limit(opts?.limit ?? RELATION_OPTIONS_LIMIT);
        return rows.map((row) => ({
            value: row.$primaryKeyValue,
            label: String(row[this.recordTitle] ?? row.$primaryKeyValue ?? ''),
        }));
    }
    async attach(ownerId, rows) {
        if (rows.length === 0)
            return;
        const owner = await this.model.findOrFail(ownerId);
        // Null prototype: the keys are caller-supplied ids, so a key of
        // "__proto__" must not hit Object.prototype.
        const payload = Object.create(null);
        for (const row of rows)
            payload[String(row.id)] = row.pivot ?? {};
        await manyClient(owner, this.name).attach(payload);
    }
    async detach(ownerId, ids) {
        if (ids.length === 0)
            return;
        const owner = await this.model.findOrFail(ownerId);
        await manyClient(owner, this.name).detach(coerceIds(ids));
    }
    async findMany(ownerId, ids) {
        if (ids.length === 0)
            return [];
        const owner = await this.model.find(ownerId);
        if (!owner)
            return [];
        const related = this.relation.relatedModel();
        return manyClient(owner, this.name).query().whereIn(related.primaryKey, coerceIds(ids));
    }
}
/** `related()` is generic on the model's relation names. The name is checked at runtime. */
function manyClient(owner, name) {
    return owner.related(name);
}
function manyToManyRelation(model, name) {
    let relation;
    try {
        relation = model.$getRelation(name);
    }
    catch {
        throw new Error(`LucidSource: model ${model.name} has no relation "${name}".`);
    }
    if (relation.type !== 'manyToMany') {
        throw new Error(`LucidSource: relation "${name}" on ${model.name} is ${relation.type ?? 'unknown'}, not manyToMany.`);
    }
    return relation;
}
