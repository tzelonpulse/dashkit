import { jsx as _jsx } from "react/jsx-runtime";
import { Input } from '../ui/input.js';
import { FieldShell } from './field_shell.js';
function toInputValue(value, time) {
    if (typeof value !== 'string' || value === '')
        return '';
    return time ? value.slice(0, 16) : value.slice(0, 10);
}
export function DateField({ node, value, error, disabled, onChange }) {
    const dateNode = node;
    const time = dateNode.time === true;
    return (_jsx(FieldShell, { node: node, error: error, children: _jsx(Input, { id: node.key, type: time ? 'datetime-local' : 'date', value: toInputValue(value, time), "aria-invalid": error ? true : undefined, disabled: disabled, onChange: (event) => onChange(event.target.value === '' ? null : event.target.value) }) }));
}
