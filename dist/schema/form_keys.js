import { FieldDef, RepeaterDef, } from "../fields.js";
export function createTabsKeyState() {
    return { index: 0, seen: new Set() };
}
/**
 * Keyless tabs take the next `tabs-<n>` from one form-wide counter, in
 * declared order. An explicit key is used as given. The def is not mutated.
 */
export function takeTabsKey(def, state) {
    const key = def.key ?? `tabs-${state.index}`;
    if (def.key === undefined)
        state.index += 1;
    if (state.seen.has(key))
        throw new Error(`duplicate tabs key "${key}"`);
    state.seen.add(key);
    return key;
}
/**
 * Assigns default grid keys, then rejects duplicate field keys
 * (repeater templates are their own scope) and duplicate layout keys
 * among siblings. Mutates grid defs that omitted a key. Tabs keys are
 * assigned later, during the build, and are not written back here.
 */
export function prepareFormDefs(defs) {
    walk(defs, new Set());
}
function walk(defs, fieldKeys) {
    const layoutKeys = new Set();
    let grids = 0;
    for (const def of defs) {
        if (def instanceof FieldDef) {
            claimField(def.key, fieldKeys);
            continue;
        }
        if (def instanceof RepeaterDef) {
            claimField(def.key, fieldKeys);
            walk(def.children, new Set());
            continue;
        }
        if (def.kind === 'tabs') {
            walkTabs(def, fieldKeys);
            continue;
        }
        claimLayout(assignLayoutKey(def, grids), layoutKeys);
        if (def.kind === 'grid')
            grids += 1;
        walk(def.children, fieldKeys);
    }
}
function walkTabs(def, fieldKeys) {
    const layoutKeys = new Set();
    for (const tab of def.children) {
        claimLayout(tab.key, layoutKeys);
        walk(tab.children, fieldKeys);
    }
}
function assignLayoutKey(def, grids) {
    if (def.kind === 'grid')
        return fillGridKey(def, grids);
    return def.key;
}
function fillGridKey(def, index) {
    if (def.key !== '')
        return def.key;
    def.key = `grid-${index}`;
    return def.key;
}
function claimField(key, keys) {
    if (keys.has(key))
        throw new Error(`duplicate field key "${key}" in form()`);
    keys.add(key);
}
function claimLayout(key, keys) {
    if (keys.has(key))
        throw new Error(`duplicate layout key "${key}" in form()`);
    keys.add(key);
}
