import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card.js';
import { NodeResolver } from '../resolver.js';
import { EmptyValue, EntryShell } from './entry_shell.js';
function rowTitle(node, row, index) {
    const labelled = node.itemLabel && row[node.itemLabel.field];
    if (labelled)
        return String(labelled);
    return `${node.itemLabel?.fallback ?? 'Item'} ${index + 1}`;
}
/** Rows rendered as read-only cards of entries — same template, display mode */
export function RepeaterEntry({ node, value }) {
    const repeaterNode = node;
    const rows = value ?? [];
    if (rows.length === 0) {
        return (_jsx(EntryShell, { node: node, children: _jsx(EmptyValue, {}) }));
    }
    return (_jsxs("div", { className: "flex flex-col gap-3", children: [_jsx("p", { className: "text-sm text-muted-foreground", children: repeaterNode.label }), rows.map((row, index) => (_jsxs(Card, { className: "gap-3 py-4", children: [_jsx(CardHeader, { className: "px-4", children: _jsx(CardTitle, { className: "text-sm", children: rowTitle(repeaterNode, row, index) }) }), _jsx(CardContent, { className: "flex flex-col gap-3 px-4", children: repeaterNode.template.map((child) => (_jsx(NodeResolver, { node: child, values: row, errors: {}, display: true, onChange: () => { } }, child.key))) })] }, index)))] }));
}
