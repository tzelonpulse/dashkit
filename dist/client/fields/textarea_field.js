import { jsx as _jsx } from "react/jsx-runtime";
import { Textarea } from '../ui/textarea.js';
import { FieldShell } from './field_shell.js';
export function TextareaField({ node, value, error, disabled, onChange }) {
    return (_jsx(FieldShell, { node: node, error: error, children: _jsx(Textarea, { id: node.key, value: value ?? '', maxLength: node.validation?.maxLength, "aria-invalid": error ? true : undefined, disabled: disabled, onChange: (event) => onChange(event.target.value) }) }));
}
