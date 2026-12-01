import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Link } from '@inertiajs/react';
import { DynamicIcon } from 'lucide-react/dynamic.js';
import { useId } from 'react';
import { applyFilters } from './table_filters.js';
import { Button } from './ui/button.js';
/** Holds the icon's box while its chunk is still loading. Same idea as an icon cell. */
function EmptyIconSlot() {
    return _jsx("span", { className: "inline-block size-12", "aria-hidden": "true" });
}
/**
 * Draws `meta.emptyState`. The server already chose the variant and the
 * copy. New uses `abilities.create`, which a read-only table has already
 * set to false. Clear filters is the toolbar reset with `{ search: true }`,
 * so it also drops `q`. The icon is decoration.
 */
export function TableEmptyState({ table, onApply }) {
    const headingId = useId();
    const state = table.meta.emptyState;
    const apply = applyFilters(table, onApply);
    if (!state)
        return null;
    return (_jsxs("div", { role: "region", "aria-labelledby": headingId, "data-slot": "empty-state", className: "flex flex-col items-center gap-3 px-6 py-16 text-center", children: [state.icon && (_jsx("span", { className: "text-muted-foreground", "aria-hidden": "true", children: _jsx(DynamicIcon, { name: state.icon, className: "size-12", "aria-hidden": "true", fallback: EmptyIconSlot }) })), _jsx("h2", { id: headingId, className: "text-lg font-semibold", children: state.heading }), state.description && (_jsx("p", { className: "max-w-md text-sm text-muted-foreground", children: state.description })), state.variant === 'empty' && table.meta.abilities.create && (_jsx(Button, { asChild: true, children: _jsx(Link, { href: table.meta.urls.create, children: "New" }) })), state.variant === 'filtered' && (_jsx(Button, { variant: "outline", onClick: () => apply('reset', { search: true }), children: "Clear filters" }))] }));
}
