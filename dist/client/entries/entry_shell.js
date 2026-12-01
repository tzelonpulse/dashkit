import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cn } from '../lib/utils.js';
import { spanProps } from '../layouts/columns.js';
/** Read-only entry chrome: muted label above the formatted value. */
export function EntryShell({ node, children }) {
    const span = spanProps(node.span);
    return (_jsxs("div", { className: cn('flex flex-col gap-1', span.className), style: span.style, children: [_jsx("p", { className: "text-sm text-muted-foreground", children: node.label }), _jsx("div", { className: "text-sm", children: children })] }));
}
/** Shared empty-value presentation across entries */
export function EmptyValue() {
    return _jsx("span", { className: "text-muted-foreground", children: "\u2014" });
}
