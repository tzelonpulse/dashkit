import { FieldDef, RepeaterDef, humanize, } from "../fields.js";
import { resolveFileUrl } from "../files.js";
import { resolveActionAccess } from "./action_access.js";
import { deriveHints, deriveItemHints, } from "./hints.js";
import { resourceLabels } from "./resource_labels.js";
import { createTabsKeyState, prepareFormDefs, takeTabsKey } from "./form_keys.js";
export async function buildForm(resource, options) {
    const { operation, record, input, prefix } = options;
    const can = options.can ?? (() => true);
    const access = options.access ??
        (async (ability, record) => ({ allowed: Boolean(await can(ability, record)) }));
    const values = record ? resource.serialize(record) : {};
    const scope = { ...values, ...input };
    const base = `${trimTrailingSlash(prefix)}/${resource.name}`;
    const context = {
        scope,
        get: (key) => scope[key],
        hints: deriveHints(resource.validator),
        reloadOn: [],
        source: resource.source,
        base,
        prefix: trimTrailingSlash(prefix),
        validator: resource.validator,
        omitKeys: new Set(options.omitKeys ?? []),
        view: operation === 'view',
        record: record ?? null,
        tabsKeys: createTabsKeyState(),
    };
    const defs = resource.form();
    prepareFormDefs(defs);
    const layout = [];
    for (const def of defs) {
        const node = await buildNode(def, context);
        if (node)
            layout.push(node);
    }
    const recordId = record
        ? record[resource.idKey]
        : null;
    return {
        resource: resource.name,
        operation,
        record: recordId === null ? null : { id: recordId },
        layout,
        meta: {
            submit: options.submit ??
                (operation === 'create'
                    ? { method: 'post', url: base }
                    : { method: 'put', url: `${base}/${recordId}` }),
            reloadOn: context.reloadOn,
            // record-level abilities are only meaningful with a record in scope;
            // the create page's submit is gated by the handler's 'create' check
            abilities: record
                ? { update: await can('update', record), delete: await can('delete', record) }
                : { update: true, delete: false },
            ...(record
                ? await buildActionSpecs(resource, record, base, context.prefix, resource.source, can, access, options.http)
                : { actions: [] }),
            ...(options.back && { back: options.back }),
        },
    };
}
/**
 * ActionSpecs for a record in scope: confirm passes through; a modal form is
 * built like any schema — fill() supplies values, the action's own VineJS
 * validator supplies hints.
 */
async function buildActionSpecs(resource, record, base, prefix, source, can, access, http) {
    const specs = [];
    const disabledActions = {};
    const gate = { http, can, access };
    for (const def of resource.actions?.() ?? []) {
        // bulk actions operate on a selection — they belong to the table, not
        // a single record's header. They stay hidden-only in this slice.
        if (def.isBulk)
            continue;
        const decision = await resolveActionAccess(def, record, gate);
        if (decision.state === 'hidden')
            continue;
        // A disabled action still needs a button spec. It does not need the
        // modal, the confirm copy, or fill() — the user cannot run it.
        if (decision.state === 'disabled') {
            specs.push(bareActionSpec(def, base));
            disabledActions[def.name] = decision.message;
            continue;
        }
        specs.push(await buildActionSpec(def, base, prefix, { record, source, resource }));
    }
    return {
        actions: specs,
        ...(Object.keys(disabledActions).length > 0 ? { disabledActions } : {}),
    };
}
/** Name, label, color, and url. No confirm, form, or fill values. */
function bareActionSpec(def, base) {
    return {
        name: def.name,
        label: def.labelText ?? humanize(def.name),
        color: def.colorValue,
        url: `${base}/actions/${def.name}`,
    };
}
/**
 * Defaults are functions of the labels because an ActionDef does not know
 * its resource. A `.confirm()` override merges in, so a body-only call
 * keeps the heading.
 */
function resolveActionConfirm(def, resource) {
    if (def.defaultConfirm) {
        if (!resource) {
            throw new Error(`Cannot resolve confirm copy for action "${def.name}" without a resource`);
        }
        return { ...def.defaultConfirm(resourceLabels(resource)), ...def.confirmOverride };
    }
    const override = def.confirmOverride;
    if (!override)
        return undefined;
    if (!override.heading) {
        throw new Error(`Action "${def.name}" .confirm() needs a heading`);
    }
    return { ...override, heading: override.heading };
}
export async function buildActionSpec(def, base, prefix, binding) {
    const spec = bareActionSpec(def, base);
    const confirm = resolveActionConfirm(def, binding?.resource);
    if (confirm)
        spec.confirm = confirm;
    if (def.formDefs && binding?.record && binding.source) {
        spec.form = await buildActionForm(def, binding.record, binding.source, base, prefix);
    }
    return spec;
}
/**
 * Modal nodes for one record. The record page and
 * `GET …/actions/:name/form` both call this, so fill(), hints, and
 * relation first-paint labels cannot drift apart.
 */
export async function buildActionForm(def, record, source, base, prefix) {
    const scope = def.fillFn ? def.fillFn({ record }) : {};
    const context = {
        scope,
        get: (key) => scope[key],
        hints: def.validatorRef ? deriveHints(def.validatorRef) : {},
        reloadOn: [],
        source,
        base,
        prefix,
        omitKeys: new Set(),
        view: false,
        record: null,
        tabsKeys: createTabsKeyState(),
    };
    const defs = def.formDefs ?? [];
    prepareFormDefs(defs);
    const form = [];
    for (const fieldDef of defs) {
        const node = await buildNode(fieldDef, context);
        if (node)
            form.push(node);
    }
    return form;
}
async function buildNode(def, context) {
    if (def instanceof FieldDef) {
        if (context.omitKeys.has(def.key))
            return null;
        if (def.viewOnly && !context.view)
            return null;
        return buildFieldNode(def, context);
    }
    if (def instanceof RepeaterDef)
        return buildRepeaterNode(def, context);
    return buildLayout(def, context);
}
async function buildLayout(def, context) {
    switch (def.kind) {
        case 'section':
            return buildSection(def, context);
        case 'tabs':
            return buildTabs(def, context);
        case 'grid':
            return buildGrid(def, context);
        case 'fieldset':
            return buildFieldset(def, context);
        default: {
            const unexpected = def;
            throw new Error(`Unknown layout kind "${unexpected.kind}"`);
        }
    }
}
async function buildChildren(defs, context) {
    const children = [];
    for (const def of defs) {
        const node = await buildNode(def, context);
        if (node)
            children.push(node);
    }
    return children;
}
async function buildSection(def, context) {
    const children = await buildChildren(def.children, context);
    if (children.length === 0)
        return null;
    return {
        type: 'section',
        key: def.key,
        label: def.label,
        ...(def.columns !== undefined && { columns: def.columns }),
        children,
    };
}
async function buildTabs(def, context) {
    const key = takeTabsKey(def, context.tabsKeys);
    const children = [];
    for (const child of def.children) {
        const node = await buildTab(child, context);
        if (node)
            children.push(node);
    }
    if (children.length === 0)
        return null;
    return { type: 'tabs', key, children };
}
async function buildTab(def, context) {
    const children = await buildChildren(def.children, context);
    if (children.length === 0)
        return null;
    return {
        type: 'tab',
        key: def.key,
        label: def.label,
        ...(def.icon !== undefined && { icon: def.icon }),
        ...(def.badge !== undefined && { badge: def.badge }),
        children,
    };
}
async function buildGrid(def, context) {
    const children = await buildChildren(def.children, context);
    if (children.length === 0)
        return null;
    return { type: 'grid', key: def.key, columns: def.columns, children };
}
async function buildFieldset(def, context) {
    const children = await buildChildren(def.children, context);
    if (children.length === 0)
        return null;
    return {
        type: 'fieldset',
        key: def.key,
        label: def.label,
        ...(def.columns !== undefined && { columns: def.columns }),
        children,
    };
}
async function buildRepeaterNode(def, context) {
    // The template is the schema for ONE row: relative keys, no values.
    // Hints come from the validator's array items schema (§10.6).
    const emptyScope = {};
    const templateContext = {
        ...context,
        scope: emptyScope,
        get: (key) => emptyScope[key],
        hints: context.validator ? deriveItemHints(context.validator, def.key) : {},
        omitKeys: context.omitKeys,
        record: null,
    };
    const template = await buildChildren(def.children, templateContext);
    return {
        type: 'repeater',
        key: def.key,
        label: def.labelText ?? humanize(def.key),
        min: def.minValue,
        ...(def.maxValue !== undefined && { max: def.maxValue }),
        reorderable: def.isReorderable,
        ...(def.itemLabelSpec && { itemLabel: def.itemLabelSpec }),
        template,
        value: context.scope[def.key] ?? [],
        visible: true,
        reactive: false,
    };
}
function booleanNodeFields(def) {
    if (def.type !== 'checkbox' && def.type !== 'toggle')
        return {};
    return {
        ...(def.isNullable ? { nullable: true } : {}),
        ...(def.trueLabelText !== undefined ? { trueLabel: def.trueLabelText } : {}),
        ...(def.falseLabelText !== undefined ? { falseLabel: def.falseLabelText } : {}),
        ...(def.nullLabelText !== undefined ? { nullLabel: def.nullLabelText } : {}),
        ...(def.booleanColors ? { colors: def.booleanColors } : {}),
    };
}
function customNodeFields(def) {
    if (def.type !== 'custom')
        return {};
    return { component: def.componentName ?? def.key, props: def.customProps ?? {} };
}
function fieldValue(def, context) {
    const serialized = context.scope[def.key] ?? null;
    if (!context.view || !def.stateFn || context.record == null)
        return serialized;
    return def.stateFn(context.record);
}
async function buildFieldNode(def, context) {
    const { get, hints, reloadOn, source, base } = context;
    if (def.isReactive) {
        reloadOn.push(def.key);
    }
    const value = fieldValue(def, context);
    const node = {
        type: def.type,
        key: def.key,
        label: def.labelText ?? humanize(def.key),
        ...(def.spanValue !== undefined && { span: def.spanValue }),
        ...(def.optionsList !== undefined && { options: def.optionsList }),
        ...booleanNodeFields(def),
        ...customNodeFields(def),
        value,
        ...(def.type === 'relation-select' && {
            valueLabel: value !== null && source.optionLabel ? await source.optionLabel(def.key, value) : null,
            multiple: false,
            searchable: def.isSearchable,
            source: {
                endpoint: `${base}/rel/${def.key}`,
                minChars: def.minCharsValue,
                debounceMs: def.debounceMsValue,
            },
        }),
        ...(def.type === 'file' && {
            valuePreviewUrl: resolveFileUrl(context.prefix, value),
            ...(def.acceptList !== undefined && { accept: def.acceptList }),
            ...(def.maxSizeKbValue !== undefined && { maxSizeKb: def.maxSizeKbValue }),
            upload: { endpoint: `${context.prefix}/uploads` },
        }),
        visible: def.visiblePredicate ? Boolean(def.visiblePredicate(get)) : true,
        reactive: def.isReactive,
        ...(hints[def.key] !== undefined && { validation: hints[def.key] }),
    };
    return node;
}
function trimTrailingSlash(prefix) {
    return prefix.endsWith('/') ? prefix.slice(0, -1) : prefix;
}
