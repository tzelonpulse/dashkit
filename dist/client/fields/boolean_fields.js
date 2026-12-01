import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { booleanStateLabel } from '#shared/column_format';
import { cn } from '../lib/utils.js';
import { spanProps } from '../layouts/columns.js';
import { Checkbox } from '../ui/checkbox.js';
import { Label } from '../ui/label.js';
import { Switch } from '../ui/switch.js';
/** Inline control + label row — the boolean-field convention */
function BooleanRow({ node, value, error, disabled, onChange, control }) {
    const checked = Boolean(value);
    const span = spanProps(node.span);
    return (_jsxs("div", { className: cn('flex flex-col gap-1', span.className), style: span.style, children: [_jsxs("div", { className: "flex items-center gap-2", children: [control === 'checkbox' ? (_jsx(Checkbox, { id: node.key, checked: checked, disabled: disabled, "aria-invalid": error ? true : undefined, onCheckedChange: (next) => onChange(next === true) })) : (_jsx(Switch, { id: node.key, checked: checked, disabled: disabled, "aria-invalid": error ? true : undefined, onCheckedChange: (next) => onChange(next) })), _jsxs(Label, { htmlFor: node.key, children: [node.label, node.validation?.required && _jsx("span", { className: "text-destructive", children: "*" })] })] }), error && _jsx("p", { className: "text-sm text-destructive", children: error })] }));
}
function triLabels(node) {
    return {
        true: booleanStateLabel(true, node),
        false: booleanStateLabel(false, node),
        null: booleanStateLabel(null, node),
    };
}
/** Yes, no, or unknown. The empty option submits null, not false. */
function TriStateField({ node, value, error, disabled, onChange }) {
    const labels = triLabels(node);
    const current = value === true ? 'true' : value === false ? 'false' : '';
    const span = spanProps(node.span);
    return (_jsxs("div", { className: cn('flex flex-col gap-1', span.className), style: span.style, children: [_jsxs(Label, { htmlFor: node.key, children: [node.label, node.validation?.required && _jsx("span", { className: "text-destructive", children: "*" })] }), _jsxs("select", { id: node.key, "aria-label": node.label, className: "border-input h-9 rounded-md border bg-transparent px-3 text-sm", value: current, disabled: disabled, "aria-invalid": error ? true : undefined, onChange: (event) => {
                    const next = event.target.value;
                    onChange(next === 'true' ? true : next === 'false' ? false : null);
                }, children: [_jsx("option", { value: "", children: labels.null }), _jsx("option", { value: "true", children: labels.true }), _jsx("option", { value: "false", children: labels.false })] }), error && _jsx("p", { className: "text-sm text-destructive", children: error })] }));
}
export function CheckboxField(props) {
    if (props.node.nullable)
        return _jsx(TriStateField, { ...props });
    return _jsx(BooleanRow, { ...props, control: "checkbox" });
}
export function ToggleField(props) {
    if (props.node.nullable)
        return _jsx(TriStateField, { ...props });
    return _jsx(BooleanRow, { ...props, control: "switch" });
}
