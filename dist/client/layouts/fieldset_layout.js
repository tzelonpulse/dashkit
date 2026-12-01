import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cn } from '../lib/utils.js';
import { GRID_COLUMN_CLASS, columnVariables } from './columns.js';
export function FieldsetLayout({ node, children }) {
    const fieldsetNode = node;
    const columns = fieldsetNode.columns;
    return (_jsxs("fieldset", { "data-slot": "fieldset", className: "min-w-0 rounded-lg border px-4 pb-4", children: [_jsx("legend", { className: "px-1 text-sm font-medium", children: fieldsetNode.label }), _jsx("div", { className: cn('gap-6', columns === undefined ? 'flex flex-col' : cn('grid', GRID_COLUMN_CLASS)), style: columns === undefined ? undefined : columnVariables(columns), children: children })] }));
}
