import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Link, usePage } from '@inertiajs/react';
import { Badge } from './ui/badge.js';
import { TooltipProvider } from './ui/tooltip.js';
import { cn } from './lib/utils.js';
import { isNavItemActive } from './nav_active.js';
function isActive(currentUrl, item) {
    return isNavItemActive(currentUrl, item);
}
function NavLink({ item }) {
    const { url } = usePage();
    return (_jsxs(Link, { href: item.url, className: cn('flex items-center justify-between rounded-md px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring', isActive(url, item)
            ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
            : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'), children: [_jsx("span", { children: item.label }), item.badge !== undefined && _jsx(Badge, { variant: "secondary", children: item.badge })] }));
}
function NavGroup({ label, items }) {
    return (_jsxs("div", { className: "flex flex-col gap-1", children: [label && (_jsx("p", { className: "px-3 pt-4 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase", children: label })), items.map((item) => (_jsx(NavLink, { item: item }, item.url)))] }));
}
/** Groups in first-appearance order; ungrouped items lead. */
function groupItems(items) {
    const groups = [];
    for (const item of items) {
        const label = item.group ?? null;
        const existing = groups.find((group) => group.label === label);
        if (existing)
            existing.items.push(item);
        else
            groups.push({ label, items: [item] });
    }
    return groups;
}
/**
 * The panel chrome: sidebar built from the server-computed NavSchema.
 * The shell root renders with or without nav, so portaled content and
 * bare borders stay inside `data-dashkit` either way. Page titles use
 * `PageHeader` (`data-slot="header"`) inside the content slot.
 */
export function AdminShell({ nav, children }) {
    return (_jsx(TooltipProvider, { children: _jsxs("div", { "data-dashkit": "", "data-slot": "shell", className: cn('min-h-full bg-background font-sans text-foreground', nav && 'flex'), children: [nav ? (_jsxs("aside", { "data-slot": "sidebar", className: "w-56 shrink-0 border-r border-sidebar-border bg-sidebar px-3 py-4 text-sidebar-foreground", children: [_jsx("p", { "data-slot": "brand", className: "px-3 pb-3 text-base font-semibold", children: nav.brand }), _jsx("nav", { "data-slot": "nav", className: "flex flex-col gap-1", children: groupItems(nav.items).map((group) => (_jsx(NavGroup, { label: group.label, items: group.items }, group.label ?? '__ungrouped'))) })] })) : null, _jsx("div", { "data-slot": "content", className: "min-w-0 flex-1", children: children })] }) }));
}
