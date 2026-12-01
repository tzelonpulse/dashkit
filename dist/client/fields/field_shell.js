import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cn } from '../lib/utils.js';
import { spanProps } from '../layouts/columns.js';
import { Label } from '../ui/label.js';
export function FieldShell({ node, error, children }) {
    const span = spanProps(node.span);
    return (_jsxs("div", { className: cn('flex flex-col gap-2', span.className), style: span.style, children: [_jsxs(Label, { htmlFor: node.key, children: [node.label, node.validation?.required && _jsx("span", { className: "text-destructive", children: "*" })] }), children, error && _jsx("p", { className: "text-sm text-destructive", children: error })] }));
}
