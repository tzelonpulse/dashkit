import { humanize } from "../fields.js";
import { resolveFileUrl } from "../files.js";
import { resolveActionAccess } from "./action_access.js";
import { buildActionSpec } from "./builder.js";
import { buildFilterIndicators } from "../filter_indicators.js";
import { EMPTY_RELATION_TOKEN, parseFilterInput, resolveRelationFilters, toFilterSpec } from "../filters.js";
import { appliedGroup, groupValue } from "../groups.js";
import { planAggregates } from "../summaries.js";
import { resolveEmptyState } from "./empty_state.js";
export async function buildTable(resource, options) {
    const { page, perPage, search, prefix } = options;
    const can = options.can ?? (() => true);
    const access = options.access ??
        (async (ability, record) => ({ allowed: Boolean(await can(ability, record)) }));
    const omit = new Set(options.omitKeys ?? []);
    const columnDefs = [
        ...(resource.table?.() ?? []).filter((def) => !omit.has(def.key)),
        ...(options.extraColumns ?? []),
    ];
    const source = options.source ?? resource.source;
    const prepared = prepareGrouping(resource, columnDefs, options, source);
    const { columns, grouping } = prepared;
    const panelPrefix = mountPrefix(prefix);
    // Image URL rewrite is per column, not per cell. Relation tables call
    // this same builder, so they pick the list up with no extra path.
    const imageKeys = columns.flatMap((column) => (column.kind === 'image' ? [column.key] : []));
    // Reject sorts the table never offered — query params are user input
    const sort = prepared.sort;
    const listSort = prepared.listSort;
    // Same rule as sort: only filters the table actually offers. The owner
    // foreign key is omitted, so it cannot override the ScopedSource scope.
    const filterDefs = (resource.filters?.() ?? []).filter((def) => !omit.has(def.key));
    const parsed = parseFilterInput(filterDefs, options.filters);
    // Resolve drops unknown relation ids before list(), and preloads options
    // in the same round of queries.
    const resolved = await resolveRelationFilters(filterDefs, parsed, options.source ?? resource.source, options.http?.logger);
    const filterIndicators = buildFilterIndicators(filterDefs, parsed, indicatorLabels(filterDefs, resolved), EMPTY_RELATION_TOKEN);
    const base = `${trimTrailingSlash(prefix)}/${resource.name}`;
    const actionBase = options.actionBase ?? base;
    const echoedSearch = search ?? null;
    const { result, summaries } = await loadPage(source, columnDefs, {
        page,
        perPage,
        sort: listSort,
        search: echoedSearch,
        filters: parsed.values,
        filterQueries: parsed.filterQueries,
        dateRanges: parsed.dateRanges,
        ...(prepared.listGroup && { group: prepared.listGroup }),
    });
    const urls = options.urls ?? { index: base, create: `${base}/create` };
    // One spec per table, not per row. A form action is `form: 'lazy'` plus
    // `formUrl`. fill(), option loaders, and hints run when the modal opens,
    // not here. A disabled row stays a name in `disabledActions`; the client
    // renders that button from the bare spec, without `formUrl`.
    const actionDefs = options.actionDefs ?? resource.actions?.() ?? [];
    const collected = options.readOnly
        ? { actions: [], bulkActions: [], headerActions: [], rowActionDefs: [] }
        : await collectActions(actionDefs, actionBase, trimTrailingSlash(prefix), resource, {
            http: options.http,
            can,
            access,
        });
    const { actions, bulkActions, headerActions, rowActionDefs } = collected;
    const accessContext = {
        http: options.http,
        can,
        access,
    };
    const rows = await Promise.all(result.rows.map((row) => buildRow(resource, row, rowActionDefs, accessContext, options.readOnly === true, imageKeys, prefix, options.extraValues, columnDefs, grouping)));
    return {
        resource: resource.name,
        columns,
        rows,
        ...groupFields(prepared.groupDefs, grouping),
        ...summaryField(summaries),
        pagination: {
            page: result.page,
            perPage: result.perPage,
            total: result.total,
            lastPage: Math.max(1, Math.ceil(result.total / result.perPage)),
        },
        sort,
        search: echoedSearch,
        filters: parsed.echo,
        filterIndicators,
        meta: {
            idKey: resource.idKey,
            urls,
            prefix: panelPrefix,
            abilities: {
                create: options.readOnly || options.allowCreate === false ? false : await can('create'),
                update: !options.readOnly,
                delete: !options.readOnly,
            },
            actions,
            bulkActions,
            ...(headerActions.length > 0 ? { headerActions } : {}),
            filters: filterDefs.map((def) => toFilterSpec(def, {
                optionsUrl: `${base}/filter-rel/${def.key}`,
                selectedLabels: resolved.selectedLabels[def.key],
                preloadedOptions: resolved.preloaded[def.key],
            })),
            ...(options.embed && { embed: options.embed }),
            ...emptyStateMeta(resource, result.total, echoedSearch, filterIndicators),
        },
    };
}
function prepareGrouping(resource, columnDefs, options, source) {
    const groupDefs = options.allowGroups === false ? [] : (resource.groups?.() ?? []);
    const grouping = appliedGroup(groupDefs, options.group);
    // ApiSource can sort by one column. The group replaces the user's sort,
    // and the headers stop being sortable for this response.
    const suspendSort = Boolean(grouping && source.groupReplacesSort);
    const columns = columnDefs.map((def) => plainHeader(toTableColumn(def), suspendSort));
    const applied = appliedSortFor(columnDefs, suspendSort ? null : options.sort);
    return {
        groupDefs,
        grouping,
        columns,
        sort: applied.echoed,
        listSort: applied.list,
        listGroup: listGroup(grouping),
    };
}
function plainHeader(column, suspendSort) {
    if (!suspendSort || !column.sortable)
        return column;
    return { ...column, sortable: false };
}
function listGroup(grouping) {
    if (!grouping)
        return undefined;
    if (!grouping.def.preloadRelation)
        return { key: grouping.def.key, dir: grouping.dir };
    return { key: grouping.def.key, dir: grouping.dir, preload: grouping.def.preloadRelation };
}
function groupFields(defs, grouping) {
    if (defs.length === 0)
        return {};
    return {
        groups: defs.map((def) => ({ key: def.key, label: def.labelFor() })),
        group: grouping ? { key: grouping.def.key, dir: grouping.dir } : null,
    };
}
function rowGroup(grouping, row, columns) {
    if (!grouping)
        return {};
    const booleanColumn = columns.some((column) => column.key === grouping.def.key && column.kind === 'boolean');
    const value = groupValue(row[grouping.def.key], {
        boolean: booleanColumn,
    });
    return { __group: { value, title: grouping.def.titleFor(row, value) } };
}
function summaryField(summaries) {
    return summaries ? { summaries } : {};
}
async function loadPage(source, columnDefs, input) {
    const listParams = {
        page: input.page,
        perPage: input.perPage,
        ...(input.sort && { sort: input.sort }),
        ...(input.group && { group: input.group }),
        ...(input.search && { search: input.search }),
        ...(input.filters && Object.keys(input.filters).length > 0 && { filters: input.filters }),
        ...(input.filterQueries && { filterQueries: input.filterQueries }),
        ...(input.dateRanges && { dateRanges: input.dateRanges }),
    };
    const planned = planAggregates(columnDefs);
    // list (page + total) and aggregate start together. No aggregate call
    // when the resource has no summaries or the source has no capability.
    const [result, aggregateValues] = await Promise.all([
        source.list(listParams),
        aggregatePromise(source, planned, listParams),
    ]);
    return { result, summaries: summariesFor(planned, aggregateValues) };
}
function aggregatePromise(source, planned, list) {
    if (planned.length === 0 || !source.aggregate)
        return Promise.resolve(undefined);
    return source.aggregate({
        aggregates: planned.map(({ alias, fn, column }) => ({ alias, fn, column })),
        ...(list.search ? { search: list.search } : {}),
        ...(list.filters ? { filters: list.filters } : {}),
        ...(list.filterQueries ? { filterQueries: list.filterQueries } : {}),
        ...(list.dateRanges ? { dateRanges: list.dateRanges } : {}),
    });
}
function summariesFor(planned, values) {
    if (!values)
        return undefined;
    const summaries = {};
    for (const item of planned) {
        const list = summaries[item.column] ?? [];
        const value = values[item.alias];
        list.push({ kind: item.fn, label: item.label, value: value === undefined ? null : value });
        summaries[item.column] = list;
    }
    return summaries;
}
function emptyStateMeta(resource, total, search, indicators) {
    const emptyState = resolveEmptyState(resource, total, search, indicators);
    return emptyState ? { emptyState } : {};
}
async function collectActions(defs, actionBase, prefix, resource, access) {
    const collected = {
        actions: [],
        bulkActions: [],
        headerActions: [],
        rowActionDefs: [],
    };
    for (const def of defs) {
        await placeAction(def, collected, actionBase, prefix, resource, access);
    }
    return collected;
}
async function placeAction(def, collected, actionBase, prefix, resource, access) {
    if (def.isBulk && def.formDefs)
        return;
    const spec = await buildActionSpec(def, actionBase, prefix, { resource });
    if (def.isHeader) {
        await placeHeader(def, spec, collected, actionBase, access);
        return;
    }
    placeRow(def, spec, collected, actionBase);
}
async function placeHeader(def, spec, collected, actionBase, access) {
    const decision = await resolveActionAccess(def, null, access);
    if (decision.state !== 'allowed')
        return;
    collected.headerActions.push(lazySpec(def, spec, actionBase));
}
function placeRow(def, spec, collected, actionBase) {
    if (def.isBulk) {
        collected.bulkActions.push({ ...spec, bulk: true });
        return;
    }
    collected.actions.push(lazySpec(def, spec, actionBase));
    collected.rowActionDefs.push(def);
}
function lazySpec(def, spec, actionBase) {
    if (!def.formDefs)
        return spec;
    return { ...spec, form: 'lazy', formUrl: `${actionBase}/actions/${def.name}/form` };
}
function appliedSortFor(defs, requested) {
    const sources = new Map();
    for (const def of defs) {
        if (!def.isSortable)
            continue;
        sources.set(def.key, def.sortSourceKey ?? def.key);
    }
    if (!requested || !sources.has(requested.key))
        return { echoed: null, list: null };
    const sourceKey = sources.get(requested.key);
    if (!sourceKey)
        return { echoed: null, list: null };
    return { echoed: requested, list: { key: sourceKey, dir: requested.dir } };
}
function toTableColumn(def) {
    const base = {
        key: def.key,
        label: def.labelText ?? humanize(def.key),
        sortable: def.isSortable,
        ...(def.toggleableSpec ? { toggleable: def.toggleableSpec } : {}),
    };
    const spec = def.spec;
    switch (spec.kind) {
        case 'text':
        case 'datetime':
            return { ...base, kind: spec.kind };
        case 'boolean':
            return spec.format
                ? { ...base, kind: 'boolean', format: spec.format }
                : { ...base, kind: 'boolean' };
        case 'custom':
            return { ...base, kind: 'custom', component: spec.component, props: spec.props };
        case 'badge':
            return spec.format
                ? { ...base, kind: 'badge', format: spec.format }
                : { ...base, kind: 'badge' };
        case 'number':
            return { ...base, kind: 'number', format: spec.format };
        case 'money':
            return { ...base, kind: 'money', format: spec.format };
        case 'icon':
            return { ...base, kind: 'icon', format: spec.format };
        case 'image':
            return { ...base, kind: 'image', format: spec.format };
        default: {
            const exhaustive = spec;
            return exhaustive;
        }
    }
}
function applyColumnState(defs, row, values) {
    let next = values;
    for (const def of defs) {
        if (!def.stateFn)
            continue;
        if (next === values)
            next = { ...values };
        next[def.key] = def.stateFn(row);
    }
    return next;
}
function rewriteImageValues(values, imageKeys, prefix) {
    if (imageKeys.length === 0)
        return values;
    const next = { ...values };
    for (const key of imageKeys) {
        if (key in next)
            next[key] = resolveFileUrl(prefix, next[key]);
    }
    return next;
}
/**
 * Per-row abilities sit next to `values`, never inside them. A read-only
 * table still asks `can('view', row)` (the View link) and forces update,
 * delete, and the action list off. Otherwise each row's checks run together.
 */
async function buildRow(resource, row, rowActionDefs, access, readOnly, imageKeys, prefix, extraValues, columnDefs, grouping) {
    const id = row[resource.idKey];
    const values = rewriteImageValues(applyColumnState(columnDefs, row, { ...resource.serialize(row), ...extraValues?.(row) }), imageKeys, prefix);
    const grouped = rowGroup(grouping, row, columnDefs);
    if (readOnly) {
        return {
            id,
            values,
            ...grouped,
            abilities: { view: Boolean(await access.can('view', row)), update: false, delete: false },
            actions: [],
        };
    }
    const [view, update, deleteAllowed, actionAccess] = await Promise.all([
        access.can('view', row),
        access.can('update', row),
        access.can('delete', row),
        Promise.all(rowActionDefs.map((def) => resolveActionAccess(def, row, access))),
    ]);
    const actions = [];
    const disabledActions = {};
    for (const [index, decision] of actionAccess.entries()) {
        const name = rowActionDefs[index].name;
        if (decision.state === 'allowed')
            actions.push(name);
        else if (decision.state === 'disabled')
            disabledActions[name] = decision.message;
    }
    return {
        id,
        values,
        ...grouped,
        abilities: {
            view: Boolean(view),
            update: Boolean(update),
            delete: Boolean(deleteAllowed),
        },
        actions,
        ...(Object.keys(disabledActions).length > 0 ? { disabledActions } : {}),
    };
}
/**
 * Chip labels prefer the existence lookup. A source that cannot resolve
 * labels leaves that map empty, and a preloaded option supplies the same
 * fallback the client used to compute.
 */
function indicatorLabels(defs, resolved) {
    const labels = {};
    for (const def of defs) {
        if (def.type !== 'relation')
            continue;
        const map = { ...resolved.selectedLabels[def.key] };
        for (const option of resolved.preloaded[def.key] ?? []) {
            const id = String(option.value);
            if (id === EMPTY_RELATION_TOKEN)
                continue;
            if (!Object.prototype.hasOwnProperty.call(map, id))
                map[id] = option.label;
        }
        labels[def.key] = map;
    }
    return labels;
}
function trimTrailingSlash(prefix) {
    return prefix.endsWith('/') ? prefix.slice(0, -1) : prefix;
}
/** `/` and `''` are the site root. A trailing slash does not change the key. */
function mountPrefix(prefix) {
    const trimmed = trimTrailingSlash(prefix);
    return trimmed === '' ? '/' : trimmed;
}
