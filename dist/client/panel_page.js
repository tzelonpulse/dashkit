import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Head } from '@inertiajs/react';
import { AdminShell } from './admin_shell.js';
import { PageHeader } from './page_header.js';
/**
 * Sidebar, document title, and heading for an app-owned page.
 * The app renders the body. Dashkit does not resolve page content.
 */
export function PanelPage({ page, nav, children }) {
    return (_jsxs(AdminShell, { nav: nav, children: [_jsx(Head, { title: page.title }), _jsxs("div", { className: "mx-auto flex w-full max-w-3xl flex-col gap-6 p-6", children: [_jsx(PageHeader, { title: page.heading, description: page.subheading }), children] })] }));
}
