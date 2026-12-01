import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, } from '../ui/select.js';
import { FieldShell } from './field_shell.js';
export function SelectField({ node, value, error, disabled, onChange }) {
    const options = node.options ?? [];
    return (_jsx(FieldShell, { node: node, error: error, children: _jsxs(Select, { value: value === null || value === undefined ? '' : String(value), disabled: disabled, onValueChange: (next) => onChange(next), children: [_jsx(SelectTrigger, { id: node.key, className: "w-full", "aria-invalid": error ? true : undefined, children: _jsx(SelectValue, { placeholder: "Select\u2026" }) }), _jsx(SelectContent, { children: options.map((option) => (_jsx(SelectItem, { value: String(option.value), children: option.label }, String(option.value)))) })] }) }));
}
