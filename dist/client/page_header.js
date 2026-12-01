import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cn } from './lib/utils.js';
/**
 * The page title region. One component owns `data-slot="header"`.
 * It is a div: a host `header` element rule must not reach it.
 */
export function PageHeader({ title, description, actions, className, }) {
    return (_jsxs("div", { "data-slot": "header", className: cn('flex items-center justify-between gap-4', className), children: [_jsxs("div", { className: "flex min-w-0 flex-col gap-1", children: [_jsx("h1", { className: "font-heading text-2xl font-semibold", children: title }), description ? _jsx("p", { className: "text-sm text-muted-foreground", children: description }) : null] }), actions ? _jsx("div", { className: "flex shrink-0 items-center gap-2", children: actions }) : null] }));
}
