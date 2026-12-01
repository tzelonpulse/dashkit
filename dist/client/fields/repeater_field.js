import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { Button } from '../ui/button.js';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card.js';
import { NodeResolver } from '../resolver.js';
function newRowKey() {
    return crypto.randomUUID();
}
/** Template defaults for a fresh row — every template key, null values */
function defaultsFor(template) {
    const row = {};
    for (const node of template) {
        if (!('children' in node))
            row[node.key] = node.value ?? null;
    }
    return row;
}
function rowTitle(node, row, index) {
    const labelled = node.itemLabel && row[node.itemLabel.field];
    if (labelled)
        return String(labelled);
    return `${node.itemLabel?.fallback ?? 'Item'} ${index + 1}`;
}
/** Slice `blocks.0.heading`-style error paths into a per-row error map */
function rowErrors(errors, repeaterKey, index) {
    const prefix = `${repeaterKey}.${index}.`;
    const sliced = {};
    for (const [path, message] of Object.entries(errors)) {
        if (path.startsWith(prefix))
            sliced[path.slice(prefix.length)] = message;
    }
    return sliced;
}
function arrayMove(items, from, to) {
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    return next;
}
export function RepeaterField({ node, value, error, errors, disabled, onChange }) {
    const repeaterNode = node;
    const rows = value ?? [];
    // Sidecar render keys (§10.4): same length/order as rows, never serialized.
    const [rowKeys, setRowKeys] = useState(() => rows.map(() => newRowKey()));
    if (rowKeys.length !== rows.length) {
        // external reset (rare): reconcile lengths without touching stable ids
        setRowKeys(rows.map((_, index) => rowKeys[index] ?? newRowKey()));
    }
    const canAdd = repeaterNode.max === undefined || rows.length < repeaterNode.max;
    const canRemove = rows.length > repeaterNode.min;
    function setRowValue(index, childKey, childValue) {
        onChange(rows.map((row, i) => (i === index ? { ...row, [childKey]: childValue } : row)));
    }
    function addRow() {
        setRowKeys([...rowKeys, newRowKey()]);
        onChange([...rows, defaultsFor(repeaterNode.template)]);
    }
    function removeRow(index) {
        setRowKeys(rowKeys.filter((_, i) => i !== index));
        onChange(rows.filter((_, i) => i !== index));
    }
    function moveRow(from, to) {
        setRowKeys(arrayMove(rowKeys, from, to));
        onChange(arrayMove(rows, from, to));
    }
    return (_jsxs("div", { className: "flex flex-col gap-3", children: [_jsxs("div", { className: "flex items-center justify-between", children: [_jsx("span", { className: "text-sm font-medium", children: repeaterNode.label }), !disabled && (_jsx(Button, { type: "button", variant: "outline", size: "sm", disabled: !canAdd, onClick: addRow, children: "Add" }))] }), error && _jsx("p", { className: "text-sm text-destructive", children: error }), rows.map((row, index) => (_jsxs(Card, { className: "gap-3 py-4", children: [_jsxs(CardHeader, { className: "flex flex-row items-center justify-between px-4", children: [_jsx(CardTitle, { className: "text-sm", children: rowTitle(repeaterNode, row, index) }), !disabled && (_jsxs("div", { className: "flex gap-1", children: [repeaterNode.reorderable && (_jsxs(_Fragment, { children: [_jsx(Button, { type: "button", variant: "ghost", size: "sm", disabled: index === 0, onClick: () => moveRow(index, index - 1), children: "\u2191" }), _jsx(Button, { type: "button", variant: "ghost", size: "sm", disabled: index === rows.length - 1, onClick: () => moveRow(index, index + 1), children: "\u2193" })] })), _jsx(Button, { type: "button", variant: "ghost", size: "sm", className: "text-destructive", disabled: !canRemove, onClick: () => removeRow(index), children: "Remove" })] }))] }), _jsx(CardContent, { className: "flex flex-col gap-4 px-4", children: repeaterNode.template.map((child) => (_jsx(NodeResolver, { node: child, 
                            // scope: this row — siblings see each other, like relative $get
                            values: row, errors: rowErrors(errors ?? {}, repeaterNode.key, index), disabled: disabled, onChange: (childKey, childValue) => setRowValue(index, childKey, childValue) }, child.key))) })] }, rowKeys[index])))] }));
}
