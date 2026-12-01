import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card.js';
import { cn } from '../lib/utils.js';
import { GRID_COLUMN_CLASS, columnVariables } from './columns.js';
export function SectionLayout({ node, children }) {
    const sectionNode = node;
    return (_jsxs(Card, { children: [_jsx(CardHeader, { children: _jsx(CardTitle, { children: sectionNode.label }) }), _jsx(CardContent, { className: cn('grid gap-6', GRID_COLUMN_CLASS), style: columnVariables(sectionNode.columns), children: children })] }));
}
