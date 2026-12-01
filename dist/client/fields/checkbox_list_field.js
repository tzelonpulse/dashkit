import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Checkbox } from '../ui/checkbox.js';
import { Label } from '../ui/label.js';
import { FieldShell } from './field_shell.js';
export function CheckboxListField({ node, value, error, disabled, onChange }) {
    const options = node.options ?? [];
    const selected = Array.isArray(value) ? value : [];
    function toggle(optionValue, checked) {
        onChange(checked
            ? [...selected, optionValue]
            : selected.filter((candidate) => String(candidate) !== String(optionValue)));
    }
    return (_jsx(FieldShell, { node: node, error: error, children: _jsx("div", { className: "flex flex-col gap-2", children: options.map((option) => (_jsxs("div", { className: "flex items-center gap-2", children: [_jsx(Checkbox, { id: `${node.key}-${option.value}`, checked: selected.some((candidate) => String(candidate) === String(option.value)), disabled: disabled, onCheckedChange: (checked) => toggle(option.value, checked === true) }), _jsx(Label, { htmlFor: `${node.key}-${option.value}`, className: "font-normal", children: option.label })] }, String(option.value)))) }) }));
}
