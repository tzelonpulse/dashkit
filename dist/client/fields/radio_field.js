import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Label } from '../ui/label.js';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group.js';
import { FieldShell } from './field_shell.js';
export function RadioField({ node, value, error, disabled, onChange }) {
    const options = node.options ?? [];
    return (_jsx(FieldShell, { node: node, error: error, children: _jsx(RadioGroup, { value: value === null || value === undefined ? undefined : String(value), disabled: disabled, onValueChange: (next) => onChange(next), children: options.map((option) => (_jsxs("div", { className: "flex items-center gap-2", children: [_jsx(RadioGroupItem, { id: `${node.key}-${option.value}`, value: String(option.value) }), _jsx(Label, { htmlFor: `${node.key}-${option.value}`, className: "font-normal", children: option.label })] }, String(option.value)))) }) }));
}
