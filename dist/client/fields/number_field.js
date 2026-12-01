import { jsx as _jsx } from "react/jsx-runtime";
import { Input } from '../ui/input.js';
import { FieldShell } from './field_shell.js';
export function NumberField({ node, value, error, disabled, onChange }) {
    return (_jsx(FieldShell, { node: node, error: error, children: _jsx(Input, { id: node.key, type: "number", value: value === null || value === undefined ? '' : String(value), "aria-invalid": error ? true : undefined, disabled: disabled, onChange: (event) => onChange(event.target.value) }) }));
}
