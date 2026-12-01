import { fail } from "./fail.js";
import { rowById, rowIds } from "./rows.js";
export function assertActionAvailable(schema, name, recordId) {
    if (isTable(schema) && recordId === undefined) {
        availableBulk(schema, name);
        return;
    }
    const state = view(schema, recordId);
    const reason = state.disabled[name];
    if (reason !== undefined) {
        fail(`action "${name}" is disabled on ${state.label}: ${reason}`, name, state.disabled);
    }
    if (!state.catalog.includes(name) || !state.allowed.includes(name)) {
        fail(`action "${name}" is not available on ${state.label} (actions: ${state.allowed.join(', ')})`, name, state.allowed);
    }
}
export function assertActionDisabled(schema, name, recordIdOrMessage, message) {
    if (isTable(schema)) {
        if (typeof recordIdOrMessage !== 'string' && typeof recordIdOrMessage !== 'number') {
            fail(`action "${name}" needs a record id (rows: ${rowIds(schema).join(', ')})`, name, rowIds(schema));
        }
        assertDisabled(tableView(schema, recordIdOrMessage), name, message);
        return;
    }
    const expected = message !== undefined
        ? message
        : typeof recordIdOrMessage === 'string'
            ? recordIdOrMessage
            : undefined;
    assertDisabled(formView(schema), name, expected);
}
export function assertActionHidden(schema, name, recordId) {
    if (isTable(schema) && recordId === undefined) {
        hiddenBulk(schema, name);
        return;
    }
    const state = view(schema, recordId);
    if (state.allowed.includes(name)) {
        fail(`action "${name}" is available on ${state.label}, not hidden`, name, state.allowed);
    }
    const reason = state.disabled[name];
    if (reason !== undefined) {
        fail(`action "${name}" is disabled on ${state.label}, not hidden`, name, reason);
    }
}
function hiddenBulk(table, name) {
    const bulk = names(table.meta.bulkActions);
    if (bulk.includes(name)) {
        fail(`action "${name}" is available on the table, not hidden`, name, bulk);
    }
    rowActionNeedsId(table, name);
}
function availableBulk(table, name) {
    const bulk = names(table.meta.bulkActions);
    if (bulk.includes(name))
        return;
    rowActionNeedsId(table, name);
    const actions = names(table.meta.actions);
    fail(`action "${name}" is not on the table (actions: ${actions.join(', ')}; bulk: ${bulk.join(', ')})`, name, [...actions, ...bulk]);
}
function rowActionNeedsId(table, name) {
    if (!names(table.meta.actions).includes(name))
        return;
    const ids = rowIds(table);
    fail(`action "${name}" needs a record id (rows: ${ids.join(', ')})`, name, ids);
}
function assertDisabled(state, name, message) {
    const actual = state.disabled[name];
    if (actual === undefined || state.allowed.includes(name)) {
        fail(`action "${name}" is not disabled on ${state.label}`, message ?? name, state.disabled);
    }
    if (message !== undefined && actual !== message) {
        fail(`action "${name}" is disabled with ${JSON.stringify(actual)}, expected ${JSON.stringify(message)}`, message, actual);
    }
}
function view(schema, recordId) {
    if (!isTable(schema))
        return formView(schema);
    if (typeof recordId !== 'string' && typeof recordId !== 'number') {
        return fail(`action needs a record id (rows: ${rowIds(schema).join(', ')})`, recordId, rowIds(schema));
    }
    return tableView(schema, recordId);
}
function tableView(table, recordId) {
    const row = rowById(table, recordId);
    return {
        label: `row ${row.id}`,
        catalog: [...names(table.meta.actions), ...names(table.meta.bulkActions)],
        allowed: row.actions,
        disabled: row.disabledActions ?? {},
    };
}
function formView(schema) {
    const disabled = schema.meta.disabledActions ?? {};
    const catalog = names(schema.meta.actions);
    return {
        label: 'the form',
        catalog,
        allowed: catalog.filter((name) => disabled[name] === undefined),
        disabled,
    };
}
function names(specs) {
    return specs.map((spec) => spec.name);
}
function isTable(schema) {
    return 'rows' in schema && 'columns' in schema;
}
