import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { Children, useContext, useState } from 'react';
import { DynamicIcon } from 'lucide-react/dynamic.js';
import { Badge } from '../ui/badge.js';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs.js';
import { ActiveTabsContext } from './active_tabs.js';
import { nodeHasErrors } from './tab_state.js';
function selectedKey(node, active, fallback) {
    if (active && node.children.some((tab) => tab.key === active))
        return active;
    return fallback;
}
export function TabsLayout({ node, children, errors }) {
    const tabsNode = node;
    const fallback = tabsNode.children[0]?.key ?? '';
    const context = useContext(ActiveTabsContext);
    const [local, setLocal] = useState(fallback);
    const selected = context
        ? selectedKey(tabsNode, context.active[tabsNode.key], fallback)
        : selectedKey(tabsNode, local, fallback);
    const panels = Children.toArray(children);
    function onValueChange(next) {
        if (context)
            context.setTab(tabsNode.key, next);
        else
            setLocal(next);
    }
    return (_jsxs(Tabs, { value: selected, onValueChange: onValueChange, children: [_jsx(TabsList, { children: tabsNode.children.map((tab) => (_jsxs(TabsTrigger, { value: tab.key, children: [tab.icon ? (_jsx(DynamicIcon, { name: tab.icon, className: "size-4", "aria-hidden": "true" })) : null, tab.label, tab.badge !== undefined && tab.badge !== '' ? (_jsx(Badge, { variant: "secondary", children: tab.badge })) : null, nodeHasErrors(tab, errors) ? (_jsxs(_Fragment, { children: [_jsx("span", { "data-slot": "tab-error", className: "size-2 shrink-0 rounded-full bg-destructive", "aria-hidden": "true" }), _jsx("span", { className: "sr-only", children: "This tab has errors" })] })) : null] }, tab.key))) }), tabsNode.children.map((tab, index) => (_jsx(TabsContent, { value: tab.key, forceMount: true, className: "flex flex-col gap-6 data-[state=inactive]:hidden", children: panels[index] }, tab.key)))] }));
}
