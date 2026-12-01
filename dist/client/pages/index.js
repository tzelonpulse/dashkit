import { jsx as _jsx } from "react/jsx-runtime";
import { AdminShell } from '../admin_shell.js';
import { ResourceTable } from '../resource_table.js';
/** One generic list page for every resource. */
export default function ResourceIndexPage({ table, nav }) {
    return (_jsx(AdminShell, { nav: nav, children: _jsx("div", { className: "mx-auto flex w-full max-w-5xl flex-col gap-4 p-6", children: _jsx(ResourceTable, { table: table }) }) }));
}
