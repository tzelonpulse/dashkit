import { jsx as _jsx } from "react/jsx-runtime";
import { cn } from '../lib/utils.js';
import { GRID_COLUMN_CLASS, columnVariables } from './columns.js';
export function GridLayout({ node, children }) {
    const gridNode = node;
    return (_jsx("div", { "data-slot": "grid", className: cn('grid gap-6', GRID_COLUMN_CLASS), style: columnVariables(gridNode.columns), children: children }));
}
