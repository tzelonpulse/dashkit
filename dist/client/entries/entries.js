import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Check, Minus, X } from 'lucide-react';
import { booleanStateLabel, readBooleanState } from '#shared/column_format';
import { Badge } from '../ui/badge.js';
import { columnColorClassName, hexTextStyle, isNamedColumnColor } from '../cells/colors.js';
import { EmptyValue, EntryShell } from './entry_shell.js';
function isEmpty(value) {
    return value === null || value === undefined || value === '';
}
export function TextEntry({ node, value }) {
    return (_jsx(EntryShell, { node: node, children: isEmpty(value) ? _jsx(EmptyValue, {}) : _jsx("span", { children: String(value) }) }));
}
export function TextareaEntry({ node, value }) {
    return (_jsx(EntryShell, { node: node, children: isEmpty(value) ? (_jsx(EmptyValue, {})) : (_jsx("p", { className: "whitespace-pre-wrap", children: String(value) })) }));
}
/** Shows the option LABEL (not the raw value), as a badge */
export function SelectEntry({ node, value }) {
    const options = node.options ?? [];
    const option = options.find((candidate) => String(candidate.value) === String(value));
    return (_jsx(EntryShell, { node: node, children: isEmpty(value) ? _jsx(EmptyValue, {}) : _jsx(Badge, { variant: "secondary", children: option?.label ?? String(value) }) }));
}
export function DatetimeEntry({ node, value }) {
    return (_jsx(EntryShell, { node: node, children: isEmpty(value) ? _jsx(EmptyValue, {}) : _jsx("span", { children: new Date(String(value)).toLocaleString() }) }));
}
/** The server pre-resolved valueLabel — never show a raw id */
export function RelationEntry({ node, value }) {
    const relationNode = node;
    return (_jsx(EntryShell, { node: node, children: isEmpty(value) ? _jsx(EmptyValue, {}) : _jsx("span", { children: relationNode.valueLabel ?? String(value) }) }));
}
function booleanLabels(node) {
    return node;
}
function explicitEntryText(state, labels) {
    if (state === true)
        return labels.trueLabel;
    if (state === false)
        return labels.falseLabel;
    return labels.nullLabel;
}
function BooleanMark({ state, label, color, showText, }) {
    const Icon = state === true ? Check : state === false ? X : Minus;
    const named = color !== undefined && isNamedColumnColor(color);
    const tone = named ? columnColorClassName[color] : state === null ? 'text-muted-foreground' : '';
    return (_jsxs("span", { role: "img", "aria-label": label, className: `inline-flex items-center gap-1 ${tone}`, style: color !== undefined && !named ? hexTextStyle(color) : undefined, children: [_jsx(Icon, { className: "size-4", "aria-hidden": "true" }), showText ? _jsx("span", { children: label }) : null] }));
}
export function BooleanEntry({ node, value }) {
    const read = readBooleanState(value);
    const labels = booleanLabels(node);
    const nullVisible = labels.nullLabel !== undefined || labels.colors?.null !== undefined;
    if (read.kind === 'raw') {
        return (_jsx(EntryShell, { node: node, children: isEmpty(value) ? _jsx(EmptyValue, {}) : _jsx("span", { children: String(value) }) }));
    }
    if (read.state === null && !nullVisible) {
        return (_jsx(EntryShell, { node: node, children: _jsx(EmptyValue, {}) }));
    }
    const text = explicitEntryText(read.state, labels);
    const label = text ?? booleanStateLabel(read.state, labels);
    if (!labels.colors) {
        return (_jsx(EntryShell, { node: node, children: _jsx(Badge, { variant: read.state ? 'secondary' : 'outline', children: label }) }));
    }
    const color = read.state === true ? labels.colors.true : read.state === false ? labels.colors.false : labels.colors.null;
    return (_jsx(EntryShell, { node: node, children: _jsx(BooleanMark, { state: read.state, label: label, color: color, showText: text !== undefined }) }));
}
/** One badge per selected option, showing labels */
export function OptionListEntry({ node, value }) {
    const options = node.options ?? [];
    const selected = Array.isArray(value) ? value : [];
    return (_jsx(EntryShell, { node: node, children: selected.length === 0 ? (_jsx(EmptyValue, {})) : (_jsx("div", { className: "flex flex-wrap gap-1", children: selected.map((candidate) => {
                const option = options.find((entry) => String(entry.value) === String(candidate));
                return (_jsx(Badge, { variant: "secondary", children: option?.label ?? String(candidate) }, String(candidate)));
            }) })) }));
}
/** Hidden fields never display */
export function HiddenEntry(_props) {
    return null;
}
export function FileEntry({ node, value }) {
    const fileNode = node;
    return (_jsx(EntryShell, { node: node, children: isEmpty(value) || !fileNode.valuePreviewUrl ? (_jsx(EmptyValue, {})) : (_jsx("img", { src: fileNode.valuePreviewUrl, alt: node.label, className: "max-h-40 w-fit rounded-md border object-contain" })) }));
}
