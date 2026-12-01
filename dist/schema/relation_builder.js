import { column } from "../columns.js";
import { PivotScopedSource } from "../data_source/pivot_scoped_source.js";
import { ScopedSource } from "../data_source/scoped_source.js";
import { humanize } from "../fields.js";
import { resourceLabels } from "./resource_labels.js";
import { buildTable } from "./table_builder.js";
const CHILD_ABILITIES = new Set(['viewAny', 'view', 'create', 'update', 'delete']);
/**
 * Compile an owner's relation managers. The active one becomes a TableSchema
 * scoped to the owner; the rest are tabs with a count badge. A child the
 * current user cannot viewAny is left out entirely. Badges use `count()`
 * (one query) and fall back to `list` when the source has no count.
 */
export async function buildRelations(options) {
    const visible = [];
    for (const def of options.definitions) {
        const child = options.resolve(def.resource);
        if (!child) {
            throw new Error(`Dashkit: relation "${def.resource}" is not a registered resource.`);
        }
        if (!(await options.can(child, 'viewAny')))
            continue;
        visible.push({ def, child });
    }
    if (visible.length === 0)
        return undefined;
    const active = visible.find((entry) => entry.def.name === options.active) ?? visible[0];
    const tabs = [];
    for (const entry of visible) {
        const source = scopedSource(entry.def, entry.child, options);
        const total = await counted(source);
        tabs.push({
            name: entry.def.name,
            label: entry.def.labelText ?? humanize(entry.def.resource),
            badge: total > 0 ? total : null,
        });
    }
    const table = await buildTable(active.child, tableOptions(active.def, active.child, options));
    return { active: active.def.name, tabs, table };
}
async function counted(source) {
    if (source.count)
        return source.count({ page: 1, perPage: 1 });
    const page = await source.list({ page: 1, perPage: 1 });
    return page.total;
}
function scopedSource(def, child, options) {
    if (def.kind === 'hasMany') {
        return new ScopedSource(child.source, def.foreignKey, options.ownerId);
    }
    return new PivotScopedSource(openCapability(def, child, options), options.ownerId, child.source);
}
function openCapability(def, child, options) {
    const ownerSource = options.ownerSource;
    if (!ownerSource?.manyToMany) {
        throw new Error(`Dashkit: relation "${def.name}" requires a source with manyToMany(). ApiSource supports HasMany only.`);
    }
    return ownerSource.manyToMany(def.name, {
        pivotColumns: def.pivotKeys,
        recordTitle: def.recordTitle,
        searchColumns: child.source.searchColumns,
        scope: def.attachQueryFn,
    });
}
function tableOptions(def, child, options) {
    const shared = {
        page: options.query.page,
        perPage: options.query.perPage,
        sort: options.query.sort,
        search: options.query.search,
        filters: options.query.filters,
        prefix: options.prefix,
        can: (ability, record) => gate(def, child, options, ability, record, 'can'),
        access: (ability, record) => gate(def, child, options, ability, record, 'access'),
        http: options.http,
        readOnly: options.readOnly,
        embed: { url: options.pageUrl, query: 'rel', relation: def.name },
        source: scopedSource(def, child, options),
        // Grouping is index-only. A relation table never sends `group`.
        allowGroups: false,
    };
    if (def.kind === 'hasMany') {
        const collection = `${options.ownerBase}/relations/${def.name}`;
        return {
            ...shared,
            urls: { index: collection, create: `${collection}/create` },
            omitKeys: [def.foreignKey],
        };
    }
    const prefix = trimSlash(options.prefix);
    return {
        ...shared,
        urls: { index: `${prefix}/${child.name}`, create: `${prefix}/${child.name}/create` },
        actionBase: `${options.ownerBase}/relations/${def.name}`,
        actionDefs: def.resolvedActions(resourceLabels(child).singular),
        extraColumns: def.pivot.map(pivotColumn),
        extraValues: (row) => pivotValues(row, def.pivotKeys),
        allowCreate: false,
    };
}
function gate(def, child, options, ability, record, mode) {
    if (def.kind === 'belongsToMany' && !CHILD_ABILITIES.has(ability)) {
        return mode === 'can' ? relationAllowed(options, ability, record) : relationResult(options, ability, record);
    }
    if (mode === 'can')
        return options.can(child, ability, record);
    if (options.access)
        return options.access(child, ability, record);
    return childResult(options, child, ability, record);
}
async function childResult(options, child, ability, record) {
    return { allowed: Boolean(await options.can(child, ability, record)) };
}
async function relationAllowed(options, ability, record) {
    return (await relationResult(options, ability, record)).allowed;
}
async function relationResult(options, ability, record) {
    if (!options.relationAccess)
        return { allowed: true };
    return options.relationAccess(ability, record);
}
function pivotColumn(def) {
    const col = column(def.key);
    if (def.labelText)
        col.label(def.labelText);
    return def.type === 'number' ? col.number() : col;
}
function pivotValues(row, keys) {
    const extras = row.$extras ?? {};
    const values = {};
    for (const key of keys) {
        const raw = extras[`pivot_${key}`];
        values[key] = raw === undefined ? null : raw;
    }
    return values;
}
function trimSlash(prefix) {
    return prefix.endsWith('/') ? prefix.slice(0, -1) : prefix;
}
