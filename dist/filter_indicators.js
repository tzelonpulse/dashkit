import { humanize } from "./fields.js";
/**
 * Built by `indicator()` and by the typed callback passed to
 * `.indicateUsing()`. The global helper accepts any field name. The
 * callback's helper only accepts keys of that filter's data.
 */
export class Indicator {
    label;
    removeFieldName;
    isRemovable = true;
    constructor(label) {
        this.label = label;
    }
    // fallow-ignore-next-line unused-class-member -- public indicator DSL, called from indicateUsing callbacks
    removeField(name) {
        this.removeFieldName = name;
        return this;
    }
    removable(removable) {
        this.isRemovable = removable;
        return this;
    }
}
/** Untyped convenience. Prefer the `indicator` argument of `.indicateUsing()`. */
export function indicator(label) {
    return new Indicator(label);
}
/**
 * Chip text for one request. No queries: labels come from the parsed
 * state and the relation lookup that already ran. A throw inside
 * `indicateUsing` is not caught.
 */
export function buildFilterIndicators(defs, parsed, relationLabels, emptyToken) {
    const chips = [];
    for (const def of defs) {
        if (!isIndicatorActive(def, parsed.echo[def.key]))
            continue;
        const data = parsed.values[def.key];
        chips.push(...indicatorsFor(def, data, relationLabels[def.key] ?? {}, emptyToken));
    }
    return chips;
}
function isIndicatorActive(def, echo) {
    if (echo === undefined || echo === '')
        return false;
    if (def.type === 'checkbox')
        return echo === true;
    if (def.type === 'form')
        return formEchoActive(echo);
    return true;
}
function formEchoActive(echo) {
    if (typeof echo !== 'object' || Array.isArray(echo))
        return false;
    return Object.values(echo).some((item) => item !== '' && item !== null && item !== undefined);
}
function indicatorsFor(def, data, labels, emptyToken) {
    if (def.indicatorFn) {
        return normalizeIndicators(def, def.indicatorFn(data, (label) => new Indicator(label)));
    }
    if (def.indicatorLabel !== undefined) {
        return [{ filter: def.key, label: def.indicatorLabel, removable: true }];
    }
    const label = defaultIndicatorLabel(def, data, labels, emptyToken);
    if (!label)
        return [];
    return [{ filter: def.key, label, removable: true }];
}
function normalizeIndicators(def, result) {
    if (!result)
        return [];
    const list = Array.isArray(result) ? result : [result];
    const chips = [];
    for (const item of list) {
        if (!item)
            continue;
        if (typeof item === 'string') {
            chips.push({ filter: def.key, label: item, removable: true });
            continue;
        }
        assertRemoveField(def, item.removeFieldName);
        chips.push({
            filter: def.key,
            label: item.label,
            removable: item.isRemovable,
            ...(item.removeFieldName !== undefined ? { removeField: item.removeFieldName } : {}),
        });
    }
    return chips;
}
function assertRemoveField(def, name) {
    if (name === undefined)
        return;
    if (def.indicatorFields.includes(name))
        return;
    throw new Error(`Filter "${def.key}": removeField "${name}" is not a field on this filter.`);
}
/**
 * The #8 chip strings. Select and relation list option labels. Ternary
 * uses its true/false label. A checkbox with no custom indicator shows
 * the filter label.
 */
function defaultIndicatorLabel(def, data, labels, emptyToken) {
    const name = def.labelText ?? humanize(def.key);
    if (def.type === 'ternary') {
        if (data === true)
            return `${name}: ${def.trueLabelText ?? 'Yes'}`;
        if (data === false)
            return `${name}: ${def.falseLabelText ?? 'No'}`;
        return '';
    }
    if (def.type === 'select' || def.type === 'relation') {
        const values = selectedValues(data);
        if (values.length === 0)
            return '';
        const rendered = values.map((value) => choiceLabel(def, value, labels, emptyToken));
        return `${name}: ${rendered.join(', ')}`;
    }
    if (def.type === 'checkbox')
        return name;
    return '';
}
function choiceLabel(def, value, labels, emptyToken) {
    if (def.type === 'relation') {
        if (value === emptyToken)
            return def.emptyOptionLabel ?? 'None';
        if (Object.prototype.hasOwnProperty.call(labels, value))
            return labels[value];
        return value;
    }
    return def.optionsList?.find((option) => String(option.value) === value)?.label ?? value;
}
function selectedValues(value) {
    if (Array.isArray(value))
        return value.map(String);
    if (typeof value === 'string' && value !== '')
        return [value];
    return [];
}
