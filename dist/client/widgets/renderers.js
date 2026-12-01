import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Link } from '@inertiajs/react';
import { formatNumberValue } from '#shared/column_format';
import { isSafeWidgetUrl } from '#shared/widget_url';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card.js';
function formatStatValue(value) {
    return formatNumberValue(value, {});
}
const statWidget = (widget) => {
    const card = (_jsxs(Card, { className: "h-full", children: [_jsxs(CardHeader, { className: "gap-1", children: [_jsx(CardDescription, { children: widget.label }), _jsx(CardTitle, { className: widget.state.status === 'error'
                            ? 'text-lg font-medium text-muted-foreground'
                            : 'text-3xl font-semibold tracking-tight', children: widget.state.status === 'error' ? "Couldn't load" : formatStatValue(widget.state.value) })] }), widget.description ? (_jsx(CardContent, { children: _jsx("p", { className: "text-sm text-muted-foreground", children: widget.description }) })) : null] }));
    if (!widget.url || !isSafeWidgetUrl(widget.url))
        return card;
    if (widget.url.startsWith('/')) {
        return (_jsx(Link, { href: widget.url, className: "block h-full rounded-xl focus-visible:ring-[3px] focus-visible:ring-ring/50", children: card }));
    }
    return (_jsx("a", { href: widget.url, className: "block h-full rounded-xl focus-visible:ring-[3px] focus-visible:ring-ring/50", children: card }));
};
/**
 * One renderer per `WidgetKind`. A missing kind fails typecheck.
 * The dashboard page only looks a renderer up.
 */
const widgetRenderers = {
    stat: statWidget,
};
export function renderWidget(widget) {
    switch (widget.kind) {
        case 'stat':
            return widgetRenderers.stat(widget);
        default: {
            const exhaustive = widget.kind;
            return exhaustive;
        }
    }
}
