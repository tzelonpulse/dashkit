import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { router } from '@inertiajs/react';
import { Badge } from './ui/badge.js';
import { ResourceTable } from './resource_table.js';
import { cn } from './lib/utils.js';
/**
 * Tabs plus the active child table. Switching tabs reloads the relations
 * prop only, so the owner form schema and unsaved values stay put.
 */
export function RelationManagers({ relations }) {
    function open(name) {
        if (name === relations.active)
            return;
        router.reload({
            only: ['relations'],
            data: { relation: name },
        });
    }
    return (_jsxs("section", { className: "flex flex-col gap-4", children: [_jsx("div", { role: "tablist", className: "flex gap-1 border-b", children: relations.tabs.map((tab) => {
                    const selected = tab.name === relations.active;
                    return (_jsxs("button", { type: "button", role: "tab", "aria-selected": selected, className: cn('-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm', selected
                            ? 'border-foreground font-medium text-foreground'
                            : 'border-transparent text-muted-foreground hover:text-foreground'), onClick: () => open(tab.name), children: [tab.label, tab.badge !== null && _jsx(Badge, { variant: "secondary", children: tab.badge })] }, tab.name));
                }) }), _jsx(ResourceTable, { table: relations.table, embedded: true }, relations.active)] }));
}
