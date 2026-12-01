import { assertJsonObject, syncJsonFunction } from "./shared/json.js";
import { assertColumnColor, assertIconName } from "./columns.js";
/**
 * Chainable definition for a single field. This is pure data + server-side
 * closures — nothing here ships to the browser.
 */
export class FieldDef {
    type;
    key;
    labelText;
    spanValue;
    isReactive = false;
    optionsList;
    visiblePredicate;
    isSearchable = false;
    minCharsValue = 1;
    debounceMsValue = 250;
    acceptList;
    maxSizeKbValue;
    /** Used by form filters. Forms ignore it. */
    defaultValue;
    /** Date fields inside `filter.dateRange({ time: true })` accept a full ISO value. */
    acceptsTime = false;
    /** Set by `field.custom` / `entry.custom`. Not a built-in type name. */
    componentName;
    /** Plain JSON. Never spread onto the node. */
    customProps;
    /** View page only. Create and edit omit the node. */
    viewOnly = false;
    /** View-page value. Synchronous and plain JSON. Not used on create or edit. */
    stateFn;
    isNullable = false;
    trueLabelText;
    falseLabelText;
    nullLabelText;
    booleanColors;
    constructor(type, key) {
        this.type = type;
        this.key = key;
    }
    /** Per-field default for a form filter. An empty URL value still clears it. */
    // fallow-ignore-next-line unused-class-member -- public field DSL, called from resources
    default(value) {
        this.defaultValue = value;
        return this;
    }
    label(label) {
        this.labelText = label;
        return this;
    }
    span(span) {
        this.spanValue = span;
        return this;
    }
    reactive() {
        this.isReactive = true;
        return this;
    }
    options(options) {
        this.optionsList = options;
        return this;
    }
    /** Server-side predicate, evaluated per render — never shipped to the client. */
    visibleWhen(predicate) {
        this.visiblePredicate = predicate;
        return this;
    }
    /** relation-select: enable free-text search against source.options() */
    searchable() {
        this.isSearchable = true;
        return this;
    }
    minChars(count) {
        this.minCharsValue = count;
        return this;
    }
    debounceMs(ms) {
        this.debounceMsValue = ms;
        return this;
    }
    /** file: accepted mime types, e.g. ['image/png', 'image/jpeg'] */
    accept(mimes) {
        this.acceptList = mimes;
        return this;
    }
    /** file: client-side size hint; the server enforces its own limit */
    maxSizeKb(kb) {
        this.maxSizeKbValue = kb;
        return this;
    }
    /**
     * View-page value, from the raw source row. Create and edit keep the
     * serialized field value. The function runs once per record, in memory.
     */
    // fallow-ignore-next-line unused-class-member -- public field DSL, called from resources
    state(fn) {
        this.stateFn = syncJsonFunction(fn, `field("${this.key}").state()`);
        return this;
    }
    /** Checkbox and toggle: submit true, false, or null. */
    // fallow-ignore-next-line unused-class-member -- public field DSL, called from resources
    nullable() {
        this.assertBooleanField('nullable');
        this.isNullable = true;
        return this;
    }
    // fallow-ignore-next-line unused-class-member -- public field DSL, called from resources
    trueLabel(label) {
        this.assertBooleanField('trueLabel');
        this.trueLabelText = label;
        return this;
    }
    // fallow-ignore-next-line unused-class-member -- public field DSL, called from resources
    falseLabel(label) {
        this.assertBooleanField('falseLabel');
        this.falseLabelText = label;
        return this;
    }
    // fallow-ignore-next-line unused-class-member -- public field DSL, called from resources
    nullLabel(label) {
        this.assertBooleanField('nullLabel');
        this.nullLabelText = label;
        return this;
    }
    // fallow-ignore-next-line unused-class-member -- public field DSL, called from resources
    colors(colors) {
        this.assertBooleanField('colors');
        for (const [state, color] of Object.entries(colors)) {
            if (color === undefined)
                continue;
            assertColumnColor(color, `field("${this.key}").colors()`, ` for ${state}`);
        }
        this.booleanColors = colors;
        return this;
    }
    assertBooleanField(method) {
        if (this.type === 'checkbox' || this.type === 'toggle')
            return;
        throw new Error(`field("${this.key}").${method}() is only available on checkbox and toggle fields.`);
    }
}
/**
 * Variable-length nested sub-form (§10). Its value is a clean indexed array
 * of row objects; row identity lives client-side only (sidecar keys).
 */
export class RepeaterDef {
    key;
    children;
    labelText;
    minValue = 0;
    maxValue;
    isReorderable = false;
    itemLabelSpec;
    constructor(key, children) {
        this.key = key;
        this.children = children;
    }
    label(label) {
        this.labelText = label;
        return this;
    }
    min(count) {
        this.minValue = count;
        return this;
    }
    max(count) {
        this.maxValue = count;
        return this;
    }
    reorderable() {
        this.isReorderable = true;
        return this;
    }
    /** Which child field supplies the row title, with a fallback text */
    itemLabel(fieldKey, fallback) {
        this.itemLabelSpec = { field: fieldKey, fallback };
        return this;
    }
}
export function repeater(key, children) {
    return new RepeaterDef(key, children);
}
function named(type, name) {
    return new FieldDef(type, name);
}
export const field = {
    text: (name) => named('text', name),
    number: (name) => named('number', name),
    textarea: (name) => named('textarea', name),
    select: (name) => named('select', name),
    date: (name) => named('date', name),
    datetime: (name) => named('datetime', name),
    relation: (name) => named('relation-select', name),
    file: (name) => named('file', name),
    checkbox: (name) => named('checkbox', name),
    toggle: (name) => named('toggle', name),
    radio: (name) => named('radio', name),
    checkboxList: (name) => named('checkbox-list', name),
    /** No visual input — the value rides form state and submits as-is */
    hidden: (name) => named('hidden', name),
    /**
     * Registered input. `component` is a name in `CustomFields`, not a built-in
     * `type`. Props stay under `props` and must be plain JSON.
     */
    custom: (component, key, props) => customField(component, key, props, false),
};
/**
 * View-page entries. A custom entry is omitted from create and edit.
 * Built-in fields in `form()` are the view entries for those keys; call
 * `.state()` on them when the view value is not the serialized field.
 */
export const entry = {
    custom: (component, key, props) => {
        const fieldKey = (key ?? component);
        const value = props === undefined ? {} : props;
        return customField(component, fieldKey, value, true);
    },
};
function customField(component, key, props, viewOnly) {
    const where = viewOnly
        ? `entry.custom("${component}", "${key}")`
        : `field.custom("${component}", "${key}")`;
    assertJsonObject(props, where);
    const def = new FieldDef('custom', key);
    def.componentName = component;
    def.customProps = props;
    def.viewOnly = viewOnly;
    return def;
}
export function section(label, options, children) {
    return {
        kind: 'section',
        key: options.key ?? slugify(label),
        label,
        columns: options.columns,
        children,
    };
}
/** Only `tab()` values. A tab cannot be declared outside `tabs()`. */
export function tabs(children, options) {
    return {
        kind: 'tabs',
        ...(options?.key !== undefined ? { key: options.key } : {}),
        children,
    };
}
export function tab(label, children, options) {
    if (options?.icon !== undefined)
        assertIconName(options.icon, `tab("${label}")`);
    return {
        kind: 'tab',
        key: options?.key ?? slugify(label),
        label,
        ...(options?.icon !== undefined ? { icon: options.icon } : {}),
        ...(options?.badge !== undefined ? { badge: options.badge } : {}),
        children,
    };
}
export function grid(options, children) {
    return {
        kind: 'grid',
        key: options.key ?? '',
        columns: options.columns,
        children,
    };
}
export function fieldset(label, children, options) {
    return {
        kind: 'fieldset',
        key: options?.key ?? slugify(label),
        label,
        ...(options?.columns !== undefined ? { columns: options.columns } : {}),
        children,
    };
}
export function humanize(key) {
    const words = key
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2') // camelCase → spaced
        .replace(/[_-]+/g, ' ')
        .toLowerCase()
        .trim();
    return words.charAt(0).toUpperCase() + words.slice(1);
}
function slugify(label) {
    return label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}
