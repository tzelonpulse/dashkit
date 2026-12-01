import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Head } from '@inertiajs/react';
import { AdminShell } from '../admin_shell.js';
import { PageHeader } from '../page_header.js';
import { renderWidget } from '../widgets/renderers.js';
/** One generic dashboard for every registered stat. There is no per-app React. */
export default function DashboardPage({ dashboard, nav }) {
    return (_jsxs(AdminShell, { nav: nav, children: [_jsx(Head, { title: "Dashboard" }), _jsxs("div", { className: "mx-auto flex w-full max-w-5xl flex-col gap-6 p-6", children: [_jsx(PageHeader, { title: "Dashboard" }), dashboard.empty ? (_jsx("p", { className: "text-sm text-muted-foreground", children: dashboard.empty })) : (_jsx("div", { className: "grid gap-4 sm:grid-cols-2 lg:grid-cols-3", children: dashboard.widgets.map((widget) => (_jsx("div", { children: renderWidget(widget) }, widget.key))) }))] })] }));
}
