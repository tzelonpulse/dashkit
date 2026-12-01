import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { X } from 'lucide-react';
import { FilterFormControl } from './form_filter.js';
import { Badge } from './ui/badge.js';
import { Button } from './ui/button.js';
import { Checkbox } from './ui/checkbox.js';
import { Switch } from './ui/switch.js';
import { Input } from './ui/input.js';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover.js';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, } from './ui/select.js';
import { RELATION_EMPTY_TOKEN, relationChoiceLabel, useRelationOptions, } from './relation_search.js';
const ALL_SENTINEL = '__all__';
function buildFilterQuery(current, patch) {
    if (patch === 'reset')
        return {};
    const next = { ...current };
    for (const [key, value] of Object.entries(patch)) {
        if (value === null)
            delete next[key];
        else
            next[key] = value;
    }
    const query = {};
    for (const [key, value] of Object.entries(next)) {
        query[key] = serializeFilterValue(value);
    }
    return query;
}
function serializeFilterValue(value) {
    if (typeof value === 'boolean')
        return value ? 'true' : 'false';
    if (typeof value === 'string')
        return value;
    if (Array.isArray(value))
        return value;
    const record = {};
    for (const [field, item] of Object.entries(value)) {
        if (item === null || item === undefined)
            continue;
        record[field] = typeof item === 'boolean' ? (item ? 'true' : 'false') : String(item);
    }
    return record;
}
function clearedPatch(spec) {
    if (spec.type === 'form' || spec.type === 'dateRange')
        return { [spec.key]: '' };
    if (spec.default !== undefined)
        return { [spec.key]: '' };
    return { [spec.key]: null };
}
/**
 * The one apply path. `'reset'` clears every filter key. Pass
 * `{ search: true }` with that reset to also drop `q`. Anything else
 * ignores the second argument.
 */
export function applyFilters(table, onApply) {
    return (patch, options) => {
        onApply(buildFilterQuery(table.filters, patch), patch === 'reset' ? options : undefined);
    };
}
/** Select, multi-select, ternary, and relation controls. They all visit through `onApply`. */
export function FilterControls({ table, onApply, }) {
    const apply = applyFilters(table, onApply);
    if (table.meta.filters.length === 0)
        return null;
    return (_jsx(_Fragment, { children: table.meta.filters.map((spec) => (_jsx(FilterControl, { table: table, spec: spec, apply: apply }, spec.key))) }));
}
/**
 * Chips come from the server. A cleared key (`''`) has no chip. Removing a
 * chip clears that filter, or one field when the chip names `removeField`.
 * Reset drops every filter param, including a chip that cannot be removed,
 * and leaves the search (`q`) in place.
 */
export function ActiveFilterChips({ table, onApply, }) {
    const apply = applyFilters(table, onApply);
    const chips = table.filterIndicators;
    if (chips.length === 0 && Object.keys(table.filters).length === 0)
        return null;
    return (_jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [chips.map((chip, index) => (_jsxs(Badge, { variant: "secondary", className: "gap-1 pr-1", children: [_jsx("span", { children: chip.label }), chip.removable && (_jsx("button", { type: "button", className: "rounded-full p-0.5 hover:bg-background", "aria-label": `Remove ${chip.label} filter`, onClick: () => apply(removeIndicator(table, chip)), children: _jsx(X, { className: "size-3" }) }))] }, `${chip.filter}:${chip.removeField ?? ''}:${index}`))), _jsx(Button, { variant: "ghost", size: "sm", onClick: () => apply('reset'), children: "Reset filters" })] }));
}
function removeIndicator(table, chip) {
    const spec = table.meta.filters.find((item) => item.key === chip.filter);
    if (!chip.removeField)
        return spec ? clearedPatch(spec) : { [chip.filter]: null };
    const current = table.filters[chip.filter];
    if (!current || typeof current !== 'object' || Array.isArray(current)) {
        return spec ? clearedPatch(spec) : { [chip.filter]: null };
    }
    return { [chip.filter]: { ...current, [chip.removeField]: '' } };
}
function FilterControl({ table, spec, apply, }) {
    switch (spec.type) {
        case 'select':
            return spec.multiple ? (_jsx(FilterMultiSelect, { table: table, spec: spec, apply: apply })) : (_jsx(FilterSelect, { table: table, spec: spec, apply: apply }));
        case 'ternary':
            return _jsx(FilterTernary, { table: table, spec: spec, apply: apply });
        case 'checkbox':
            return _jsx(FilterCheckbox, { table: table, spec: spec, apply: apply });
        case 'form':
        case 'dateRange':
            return _jsx(FilterFormControl, { table: table, spec: spec, apply: apply });
        case 'relation':
            return _jsx(FilterRelation, { table: table, spec: spec, apply: apply });
        default: {
            const exhaustive = spec;
            return exhaustive;
        }
    }
}
function FilterSelect({ table, spec, apply, }) {
    const applied = table.filters[spec.key];
    const value = typeof applied === 'string' && applied !== '' ? applied : ALL_SENTINEL;
    return (_jsxs(Select, { value: value, onValueChange: (next) => {
            if (next === ALL_SENTINEL)
                apply(clearedPatch(spec));
            else
                apply({ [spec.key]: next });
        }, children: [_jsxs(SelectTrigger, { size: "sm", className: "min-w-32", children: [_jsxs("span", { className: "text-muted-foreground", children: [spec.label, ":"] }), _jsx(SelectValue, {})] }), _jsxs(SelectContent, { children: [_jsx(SelectItem, { value: ALL_SENTINEL, children: "All" }), spec.options.map((option) => (_jsx(SelectItem, { value: String(option.value), children: option.label }, String(option.value))))] })] }));
}
function FilterMultiSelect({ table, spec, apply, }) {
    const selected = selectedValues(table.filters[spec.key]);
    const summary = selected.length === 0
        ? 'All'
        : selected.map((value) => optionLabel(spec, value)).join(', ');
    function toggle(optionValue, checked) {
        const next = checked
            ? [...selected, optionValue]
            : selected.filter((value) => value !== optionValue);
        if (next.length === 0)
            apply(clearedPatch(spec));
        else
            apply({ [spec.key]: next });
    }
    return (_jsxs(Popover, { children: [_jsx(PopoverTrigger, { asChild: true, children: _jsxs(Button, { variant: "outline", size: "sm", className: "min-w-32", children: [_jsxs("span", { className: "text-muted-foreground", children: [spec.label, ":"] }), _jsx("span", { children: summary })] }) }), _jsx(PopoverContent, { align: "start", className: "w-56 p-2", children: spec.options.map((option) => {
                    const value = String(option.value);
                    return (_jsxs("label", { className: "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent", children: [_jsx(Checkbox, { checked: selected.includes(value), onCheckedChange: (state) => toggle(value, state === true) }), option.label] }, value));
                }) })] }));
}
function FilterTernary({ table, spec, apply, }) {
    const applied = table.filters[spec.key];
    const value = applied === true ? 'true' : applied === false ? 'false' : ALL_SENTINEL;
    return (_jsxs(Select, { value: value, onValueChange: (next) => {
            if (next === ALL_SENTINEL)
                apply(clearedPatch(spec));
            else
                apply({ [spec.key]: next === 'true' });
        }, children: [_jsxs(SelectTrigger, { size: "sm", className: "min-w-32", children: [_jsxs("span", { className: "text-muted-foreground", children: [spec.label, ":"] }), _jsx(SelectValue, {})] }), _jsxs(SelectContent, { children: [_jsx(SelectItem, { value: ALL_SENTINEL, children: spec.placeholder }), _jsx(SelectItem, { value: "true", children: spec.trueLabel }), _jsx(SelectItem, { value: "false", children: spec.falseLabel })] })] }));
}
function FilterCheckbox({ table, spec, apply, }) {
    const checked = table.filters[spec.key] === true;
    const control = spec.toggle ? (_jsx(Switch, { id: `filter-${spec.key}`, checked: checked, onCheckedChange: (next) => {
            if (next)
                apply({ [spec.key]: true });
            else
                apply(clearedPatch(spec));
        } })) : (_jsx(Checkbox, { id: `filter-${spec.key}`, checked: checked, onCheckedChange: (next) => {
            if (next === true)
                apply({ [spec.key]: true });
            else
                apply(clearedPatch(spec));
        } }));
    return (_jsxs("label", { htmlFor: `filter-${spec.key}`, className: "flex items-center gap-2 rounded-md border px-2 py-1 text-sm", children: [control, spec.label] }));
}
function FilterRelation({ table, spec, apply, }) {
    const selected = selectedValues(table.filters[spec.key]);
    const relation = useRelationOptions(spec.optionsUrl, {
        debounceMs: 300,
        preloaded: spec.preload ? (spec.options ?? []) : undefined,
    });
    const options = mergeRelationOptions(spec, relation.options, selected);
    const summary = selected.length === 0 ? 'All' : selected.map((value) => relationLabel(spec, value)).join(', ');
    function choose(value, checked = true) {
        if (spec.multiple) {
            const next = checked
                ? [...selected.filter((item) => item !== value), value]
                : selected.filter((item) => item !== value);
            if (next.length === 0)
                apply(clearedPatch(spec));
            else
                apply({ [spec.key]: next });
            return;
        }
        apply({ [spec.key]: value });
        relation.onOpenChange(false);
    }
    return (_jsxs(Popover, { open: relation.open, onOpenChange: relation.onOpenChange, children: [_jsx(PopoverTrigger, { asChild: true, children: _jsxs(Button, { variant: "outline", size: "sm", className: "min-w-32 max-w-80", children: [_jsxs("span", { className: "text-muted-foreground", children: [spec.label, ":"] }), _jsx("span", { className: "truncate", children: summary })] }) }), _jsxs(PopoverContent, { align: "start", className: "w-72 p-2", children: [spec.searchable && (_jsx(Input, { autoFocus: true, placeholder: `Search ${spec.label.toLowerCase()}…`, value: relation.query, onChange: (event) => relation.onQueryChange(event.target.value), className: "mb-2" })), _jsxs("div", { className: "flex max-h-64 flex-col gap-0.5 overflow-y-auto", children: [spec.emptyOption && (_jsx(RelationChoice, { multiple: spec.multiple, checked: selected.includes(RELATION_EMPTY_TOKEN), label: spec.emptyOption.label, onChoose: (checked) => choose(RELATION_EMPTY_TOKEN, checked) })), options.map((option) => {
                                const value = String(option.value);
                                return (_jsx(RelationChoice, { multiple: spec.multiple, checked: selected.includes(value), label: option.label, onChoose: (checked) => choose(value, checked) }, value));
                            }), relation.status === 'error' && (_jsx("p", { className: "px-2 py-1.5 text-sm text-muted-foreground", children: "Couldn't load options." })), relation.status !== 'loading' &&
                                relation.status !== 'error' &&
                                options.length === 0 &&
                                !spec.emptyOption && (_jsx("p", { className: "px-2 py-1.5 text-sm text-muted-foreground", children: "No results." })), relation.status === 'loading' && (_jsx("p", { className: "px-2 py-1.5 text-sm text-muted-foreground", children: "Loading\u2026" }))] }), relation.capped && relation.status !== 'error' && (_jsx("p", { className: "px-2 pt-2 text-xs text-muted-foreground", children: "Type to search to see more." }))] })] }));
}
function RelationChoice({ multiple, checked, label, onChoose, }) {
    if (!multiple) {
        return (_jsx("button", { type: "button", role: "option", "aria-selected": checked, className: "rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent", onClick: () => onChoose(true), children: label }));
    }
    return (_jsxs("label", { className: "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent", children: [_jsx(Checkbox, { checked: checked, onCheckedChange: (state) => onChoose(state === true) }), label] }));
}
function mergeRelationOptions(spec, fetched, selected) {
    const byValue = new Map();
    for (const option of fetched)
        byValue.set(String(option.value), option.label);
    for (const value of selected) {
        if (value === RELATION_EMPTY_TOKEN || byValue.has(value))
            continue;
        byValue.set(value, relationLabel(spec, value));
    }
    return [...byValue].map(([value, label]) => ({ value, label }));
}
function relationLabel(spec, value) {
    return relationChoiceLabel(value, spec.selectedLabels, spec.options, spec.emptyOption?.label);
}
function selectedValues(value) {
    if (Array.isArray(value))
        return value.map(String);
    if (typeof value === 'string' && value !== '')
        return [value];
    return [];
}
function optionLabel(spec, value) {
    return spec.options.find((option) => String(option.value) === value)?.label ?? value;
}
