import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Check, Minus, X } from 'lucide-react';
import { DynamicIcon } from 'lucide-react/dynamic.js';
import { booleanStateLabel, formatMoneyValue, formatNumberValue, readBooleanState, } from '#shared/column_format';
import { resolveCell } from '../custom_registry.js';
import { UnknownNode } from '../unknown_node.js';
import { Badge } from '../ui/badge.js';
import { iconCellContent } from './icon_cell.js';
import { columnColorBadgeVariant, columnColorClassName, hexBadgeStyle, hexTextStyle, isNamedColumnColor, UNMAPPED_BADGE_VARIANT, } from './colors.js';
function EmptyValue() {
    return _jsx("span", { className: "text-muted-foreground", children: "\u2014" });
}
function isEmpty(value) {
    return value === null || value === undefined;
}
const textCell = ({ value }) => {
    if (isEmpty(value))
        return _jsx(EmptyValue, {});
    return _jsx("span", { children: String(value) });
};
const badgeCell = ({ column, value }) => {
    if (isEmpty(value))
        return _jsx(EmptyValue, {});
    const color = column.format?.colors?.[String(value)];
    if (color && !isNamedColumnColor(color)) {
        return _jsx(Badge, { style: hexBadgeStyle(color), children: String(value) });
    }
    const variant = color ? columnColorBadgeVariant[color] : UNMAPPED_BADGE_VARIANT;
    return _jsx(Badge, { variant: variant, children: String(value) });
};
const datetimeCell = ({ value }) => {
    if (isEmpty(value))
        return _jsx(EmptyValue, {});
    return _jsx("span", { children: new Date(String(value)).toLocaleString() });
};
const DEFAULT_BOOLEAN_COLOR = {
    true: 'success',
    false: 'danger',
    null: 'gray',
};
function explicitBooleanText(state, format) {
    if (state === true)
        return format?.trueLabel;
    if (state === false)
        return format?.falseLabel;
    return format?.nullLabel;
}
/** Null stays the empty dash until the column opts into that state. */
function nullBooleanIsVisible(format) {
    return format?.nullLabel !== undefined || format?.colors?.null !== undefined;
}
function booleanIconColor(state, colors) {
    const chosen = state === true ? colors?.true : state === false ? colors?.false : colors?.null;
    if (chosen)
        return chosen;
    if (state === true)
        return DEFAULT_BOOLEAN_COLOR.true;
    if (state === false)
        return DEFAULT_BOOLEAN_COLOR.false;
    return DEFAULT_BOOLEAN_COLOR.null;
}
const booleanCell = ({ column, value }) => {
    const read = readBooleanState(value);
    if (read.kind === 'raw')
        return _jsx("span", { children: String(value) });
    if (read.state === null && !nullBooleanIsVisible(column.format))
        return _jsx(EmptyValue, {});
    const text = explicitBooleanText(read.state, column.format);
    const label = text ?? booleanStateLabel(read.state, column.format);
    const color = booleanIconColor(read.state, column.format?.colors);
    const named = isNamedColumnColor(color);
    const Icon = read.state === true ? Check : read.state === false ? X : Minus;
    return (_jsxs("span", { role: "img", "aria-label": label, className: named ? `inline-flex items-center gap-1 ${columnColorClassName[color]}` : 'inline-flex items-center gap-1', style: named ? undefined : hexTextStyle(color), children: [_jsx(Icon, { className: "size-4", "aria-hidden": "true" }), text !== undefined ? _jsx("span", { children: text }) : null] }));
};
const numberCell = ({ column, value }) => {
    if (isEmpty(value))
        return _jsx(EmptyValue, {});
    return _jsx("span", { children: formatNumberValue(value, column.format) });
};
const moneyCell = ({ column, value }) => {
    if (isEmpty(value))
        return _jsx(EmptyValue, {});
    return _jsx("span", { children: formatMoneyValue(value, column.format) });
};
/** Holds the icon's box while its chunk is still loading. */
function IconSlot() {
    return _jsx("span", { className: "inline-block size-4", "aria-hidden": "true" });
}
const iconCell = ({ column, value }) => {
    const content = iconCellContent(value, column.format.map);
    if (content.kind === 'empty')
        return _jsx(EmptyValue, {});
    if (content.kind === 'text')
        return _jsx("span", { children: content.text });
    const color = column.format.colors?.[String(value)];
    const named = color !== undefined && isNamedColumnColor(color);
    return (_jsx("span", { role: "img", "aria-label": String(value), className: named
            ? `inline-flex size-4 items-center justify-center ${columnColorClassName[color]}`
            : 'inline-flex size-4 items-center justify-center', style: color !== undefined && !named ? hexTextStyle(color) : undefined, children: _jsx(DynamicIcon, { name: content.name, className: "size-4", "aria-hidden": "true", fallback: IconSlot }) }));
};
const imageCell = ({ column, value }) => {
    if (isEmpty(value) || value === '')
        return _jsx(EmptyValue, {});
    const { size, rounded } = column.format;
    return (_jsx("img", { src: String(value), alt: column.label, width: size, height: size, className: rounded ? 'rounded-full object-cover' : 'rounded-md object-cover', style: { width: size, height: size } }));
};
const customCell = ({ column, value, row }) => {
    const Cell = resolveCell(column.component);
    if (!Cell)
        return _jsx(UnknownNode, { type: column.component });
    return _jsx(Cell, { value: value, row: row, column: column });
};
/**
 * Lookup of cell renderers, one per `ColumnKind`. The custom member asks
 * the column registry. `ResourceTable` only indexes this map.
 */
const cellRenderers = {
    text: textCell,
    badge: badgeCell,
    datetime: datetimeCell,
    boolean: booleanCell,
    number: numberCell,
    money: moneyCell,
    icon: iconCell,
    image: imageCell,
    custom: customCell,
};
export function renderCell(column, value, row) {
    // Correlated union: the entry for `column.kind` expects that variant.
    // New kinds are added on `cellRenderers`; this lookup stays as it is.
    const render = cellRenderers[column.kind];
    return render({ column, value, row });
}
