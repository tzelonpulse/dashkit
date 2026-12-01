import { DateTime } from 'luxon';
import { humanize } from "./fields.js";
import { coerceBoolean } from "./shared/column_format.js";
import { syncJsonFunction } from "./shared/json.js";
/**
 * One way to group an index table. `titleFrom` runs on the server over the
 * row already loaded for the page. It is synchronous and returns a string.
 * It does not run a query. A foreign key's related row has to be preloaded
 * with `.preload(relation)` so the title can read it.
 */
export class GroupDef {
    key;
    labelText;
    /** Relation name Lucid preloads while this group is active. */
    preloadRelation;
    titleFromFn;
    constructor(key) {
        this.key = key;
    }
    label(label) {
        this.labelText = label;
        return this;
    }
    /**
     * Title for a non-null group value. Sync plain text, like `.state()`.
     * A null value is always titled "None" and does not call this function.
     */
    titleFrom(fn) {
        const read = syncJsonFunction(fn, `group("${this.key}").titleFrom()`);
        this.titleFromFn = (row) => {
            const value = read(row);
            if (typeof value !== 'string') {
                throw new Error(`group("${this.key}").titleFrom() must return a string.`);
            }
            return value;
        };
        return this;
    }
    /**
     * Lucid relation to preload with the page. The model must declare it.
     * `defineResource` checks that on a source that implements `assertGroup`.
     * The name is copied onto the list request. It is not stored on the source.
     */
    preload(relation) {
        if (typeof relation !== 'string' || relation.trim() === '') {
            throw new Error(`group("${this.key}").preload() needs a relation name.`);
        }
        this.preloadRelation = relation;
        return this;
    }
    /** Header label. Falls back to the humanized key. */
    labelFor() {
        const label = this.labelText?.trim();
        return label ? label : humanize(this.key);
    }
    /** "None" for a null value. Otherwise `titleFrom`, or the value itself. */
    titleFor(row, value) {
        if (value === null)
            return 'None';
        if (!this.titleFromFn)
            return value;
        return this.titleFromFn(row);
    }
}
export function group(key) {
    if (typeof key !== 'string' || key.trim() === '') {
        throw new Error('group() needs a column key.');
    }
    return new GroupDef(key);
}
/**
 * The group column's value, as a string or null. Dates and numbers become
 * strings here so the client can compare group identity with `===` on both
 * dialects. A boolean column maps `true`/`false`, `1`/`0`, and the strings
 * `"true"`/`"false"`/`"1"`/`"0"` to `"true"` or `"false"`. A null or
 * undefined cell is the "None" group.
 */
export function groupValue(raw, options) {
    if (raw === null || raw === undefined)
        return null;
    if (options?.boolean) {
        const coerced = coerceBoolean(raw);
        if (coerced !== null)
            return coerced ? 'true' : 'false';
    }
    if (DateTime.isDateTime(raw))
        return raw.toUTC().toISO();
    if (raw instanceof Date)
        return DateTime.fromJSDate(raw).toUTC().toISO();
    if (typeof raw === 'number')
        return Number.isFinite(raw) ? String(raw) : null;
    if (typeof raw === 'string' || typeof raw === 'boolean' || typeof raw === 'bigint') {
        return String(raw);
    }
    return String(raw);
}
/**
 * Unknown keys are dropped. Anything other than `desc` is ascending,
 * including a missing or unrecognized direction. Neither case is an error.
 */
export function appliedGroup(defs, requested) {
    if (!requested || requested.key === '')
        return null;
    const def = defs.find((item) => item.key === requested.key);
    if (!def)
        return null;
    return { def, dir: requested.dir === 'desc' ? 'desc' : 'asc' };
}
/**
 * Boot checks. Column keys starting with `__` are reserved for row payload
 * fields such as `__group`. A Lucid source maps the group key through
 * `assertGroup` (column plus optional preload). The check stores nothing.
 * Any other source with `columnName` uses that. A preload on a source that
 * cannot preload throws.
 */
export function assertResourceGroups(resourceName, columns, groups, source) {
    for (const column of columns)
        assertPublicColumnKey(resourceName, column.key);
    if (!groups || groups.length === 0)
        return;
    const seen = new Set();
    for (const item of groups) {
        if (seen.has(item.key)) {
            throw new Error(`defineResource("${resourceName}"): duplicate group "${item.key}".`);
        }
        seen.add(item.key);
        if (item.preloadRelation && !source.assertGroup) {
            throw new Error(`defineResource("${resourceName}"): group("${item.key}").preload("${item.preloadRelation}") needs a source that can preload relations.`);
        }
        if (source.assertGroup) {
            source.assertGroup({ key: item.key, preload: item.preloadRelation });
            continue;
        }
        source.columnName?.(item.key);
    }
}
function assertPublicColumnKey(resourceName, key) {
    if (!key.startsWith('__'))
        return;
    throw new Error(`defineResource("${resourceName}"): column key "${key}" is reserved. Column keys starting with "__" are not allowed.`);
}
