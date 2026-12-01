import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useRef, useState } from 'react';
import { NodeResolver } from './resolver.js';
import { Button } from './ui/button.js';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover.js';
/**
 * Form-filter fields use the same resolver as resource forms. Text and
 * number commit on blur or Enter. Other fields commit on change. The URL
 * is the only stored state: local draft text is keyed by the echoed value,
 * so a visit remounts the fields from the server.
 */
export function FilterFormControl({ table, spec, apply, }) {
    const echoed = table.filters[spec.key];
    return (_jsx(FilterFormFields, { spec: spec, echoed: isRecord(echoed) ? echoed : {}, apply: apply }, JSON.stringify(echoed ?? null)));
}
function FilterFormFields({ spec, echoed, apply, }) {
    const [draft, setDraft] = useState(() => textDraft(spec, echoed));
    // A second field can commit before the first visit returns. The ref keeps
    // that first edit instead of spreading the stale echo.
    const pending = useRef({ ...echoed });
    function commit(patch) {
        const next = { ...pending.current };
        for (const [key, value] of Object.entries(patch)) {
            next[key] = value === null ? '' : value;
        }
        pending.current = next;
        apply({ [spec.key]: next });
    }
    function onChange(key, value) {
        const field = spec.fields.find((item) => item.key === key);
        if (field?.type === 'text' || field?.type === 'number') {
            setDraft((current) => ({ ...current, [key]: value === null || value === undefined ? '' : String(value) }));
            return;
        }
        if (value === null || value === undefined || value === '')
            commit({ [key]: null });
        else if (typeof value === 'boolean')
            commit({ [key]: value ? 'true' : 'false' });
        else
            commit({ [key]: String(value) });
    }
    function commitText(target) {
        if (!(target instanceof HTMLInputElement))
            return;
        if (target.type !== 'text' && target.type !== 'number')
            return;
        const key = target.id;
        if (!spec.fields.some((item) => item.key === key))
            return;
        commit({ [key]: draft[key] ?? '' });
    }
    return (_jsxs(Popover, { children: [_jsx(PopoverTrigger, { asChild: true, children: _jsxs(Button, { variant: "outline", size: "sm", className: "min-w-32", children: [_jsxs("span", { className: "text-muted-foreground", children: [spec.label, ":"] }), _jsx("span", { children: summary(spec, echoed) })] }) }), _jsx(PopoverContent, { align: "start", className: "flex w-64 flex-col gap-3", onBlur: (event) => commitText(event.target), onKeyDown: (event) => {
                    if (event.key !== 'Enter')
                        return;
                    event.preventDefault();
                    commitText(event.target);
                }, children: spec.fields.map((field) => (_jsx(NodeResolver, { node: field, values: displayValues(spec, echoed, draft), errors: {}, onChange: onChange }, field.key))) })] }));
}
function textDraft(spec, echoed) {
    const draft = {};
    for (const field of spec.fields) {
        if (field.type !== 'text' && field.type !== 'number')
            continue;
        const value = echoed[field.key];
        draft[field.key] = value === undefined || value === null || value === '' ? '' : String(value);
    }
    return draft;
}
function displayValues(spec, echoed, draft) {
    const values = {};
    for (const field of spec.fields) {
        if (field.type === 'text' || field.type === 'number') {
            values[field.key] = draft[field.key] ?? '';
            continue;
        }
        values[field.key] = displayValue(field, echoed[field.key]);
    }
    return values;
}
function displayValue(field, value) {
    if (value === undefined || value === null || value === '')
        return null;
    if (field.type === 'checkbox')
        return value === true || value === 'true';
    return value;
}
function summary(spec, echoed) {
    const parts = spec.fields.flatMap((field) => {
        const value = echoed[field.key];
        if (value === undefined || value === null || value === '' || value === false)
            return [];
        if (value === true)
            return [field.label];
        return [String(value)];
    });
    return parts.length > 0 ? parts.join(', ') : 'All';
}
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
