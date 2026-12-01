import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Link, router } from '@inertiajs/react';
import { Fragment, useRef, useState } from 'react';
import { formatSummaryValue } from '#shared/column_format';
import { ActionBar } from './actions/action_bar.js';
import { ActionButton } from './actions/action_button.js';
import { useColumnVisibility } from './column_visibility.js';
import { ColumnPicker } from './column_picker.js';
import { renderCell } from './cells/renderers.js';
import { TableEmptyState } from './table_empty_state.js';
import { ActiveFilterChips, FilterControls } from './table_filters.js';
import { Button } from './ui/button.js';
import { Checkbox } from './ui/checkbox.js';
import { Input } from './ui/input.js';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select.js';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow, } from './ui/table.js';
import { PageHeader } from './page_header.js';
import { humanizeTitle } from './title.js';
function indexHeading(table) {
    return (_jsx(PageHeader, { title: humanizeTitle('view', table.resource), actions: table.meta.abilities.create ? (_jsx(Button, { asChild: true, children: _jsx(Link, { href: table.meta.urls.create, children: "New" }) })) : null }));
}
/** A title row whenever the group value changes, compared with `===`. */
function groupTitleBefore(rows, index) {
    const group = rows[index]?.__group;
    if (!group)
        return false;
    const previous = rows[index - 1]?.__group;
    if (!previous)
        return true;
    return previous.value !== group.value;
}
function columnShown(column, visibility) {
    return !column.toggleable || visibility[column.key] === true;
}
function cleanQuery(query) {
    for (const [key, value] of Object.entries(query)) {
        if (value === undefined || value === null) {
            delete query[key];
            continue;
        }
        // Keep '' inside `filter` so a cleared default stays cleared, and keep
        // an empty filter object so a reset replaces the previous query instead
        // of merging with it.
        if (key === 'filter' && typeof value === 'object') {
            const filters = value;
            for (const [filterKey, filterValue] of Object.entries(filters)) {
                if (filterValue === undefined || filterValue === null)
                    delete filters[filterKey];
            }
            continue;
        }
        if (value === '')
            delete query[key];
        else if (typeof value === 'object' && Object.keys(value).length === 0)
            delete query[key];
    }
    return query;
}
function reloadRelation(relation, queryKey, state) {
    const query = state;
    router.reload({
        only: ['relations'],
        data: { relation, [queryKey]: query },
    });
}
const NO_GROUP = '\0';
function tableState(table, overrides = {}) {
    return cleanQuery({
        page: table.pagination.page,
        ...(table.sort && { sort: table.sort.key, dir: table.sort.dir }),
        ...(table.group && {
            group: table.group.key,
            ...(table.group.dir === 'desc' ? { groupDir: 'desc' } : {}),
        }),
        ...(table.search && { q: table.search }),
        ...(Object.keys(table.filters).length > 0 && { filter: table.filters }),
        ...overrides,
    });
}
/**
 * A row action 403 means the rendered permissions are stale. Reload only
 * the table (a partial reload, so hosts that dismiss toasts on navigation
 * keep the error on screen) and let the next schema hide the action.
 */
function refetchTable(table) {
    return new Promise((resolve) => {
        if (table.meta.embed) {
            const state = tableState(table);
            router.reload({
                only: ['relations'],
                data: { relation: table.meta.embed.relation, [table.meta.embed.query]: state },
                onFinish: () => resolve(),
            });
            return;
        }
        router.reload({ only: ['table'], onFinish: () => resolve() });
    });
}
function visitIndex(table, overrides, options) {
    const state = tableState(table, overrides);
    // Inertia merges the query. Omitting a key keeps it. `undefined`
    // overwrites it, and stringify then drops the key. cleanQuery would
    // delete that `undefined`, so set it after.
    if (options?.search)
        state.q = undefined;
    if (options?.clearGroup) {
        state.group = undefined;
        state.groupDir = undefined;
    }
    if (options?.clearGroupDir)
        state.groupDir = undefined;
    if (table.meta.embed) {
        // Only the child table. Replacing the whole page would rebuild the owner
        // form from the saved record and hide fields the user has not saved yet.
        reloadRelation(table.meta.embed.relation, table.meta.embed.query, state);
        return;
    }
    router.get(table.meta.urls.index, state, { preserveScroll: true });
}
function CellValue({ column, row }) {
    return renderCell(column, row.values[column.key], row);
}
function SummaryCell({ column, items }) {
    if (!items || items.length === 0)
        return null;
    return (_jsx("div", { className: "flex flex-col gap-1", children: items.map((item) => (_jsxs("div", { children: [_jsx("div", { className: "text-xs font-normal text-muted-foreground", children: item.label }), _jsx("div", { children: formatSummaryValue(item.kind, item.value, column) })] }, item.kind))) }));
}
function visibleSummaries(columns, summaries) {
    if (!summaries)
        return false;
    return columns.some((column) => (summaries[column.key]?.length ?? 0) > 0);
}
function SummaryFooter({ table, columns, selectable, }) {
    if (!visibleSummaries(columns, table.summaries))
        return null;
    return (_jsx(TableFooter, { children: _jsxs(TableRow, { children: [selectable && _jsx(TableCell, {}), columns.map((column) => (_jsx(TableCell, { children: _jsx(SummaryCell, { column: column, items: table.summaries?.[column.key] }) }, column.key))), _jsx(TableCell, {})] }) }));
}
/** Shown under the empty state, where the table footer is not on screen. */
function SummaryStrip({ table, columns }) {
    if (!visibleSummaries(columns, table.summaries))
        return null;
    return (_jsx("div", { role: "region", "aria-label": "Column summaries", className: "flex flex-wrap gap-6 border-t px-3 py-3 text-sm", children: columns.map((column) => {
            const items = table.summaries?.[column.key];
            if (!items || items.length === 0)
                return null;
            return (_jsxs("div", { children: [_jsx("div", { className: "text-xs text-muted-foreground", children: column.label }), _jsx(SummaryCell, { column: column, items: items })] }, column.key));
        }) }));
}
function GroupControl({ table }) {
    const groups = table.groups;
    if (!groups || groups.length === 0)
        return null;
    const active = table.group;
    return (_jsxs(_Fragment, { children: [_jsxs(Select, { value: active?.key ?? NO_GROUP, onValueChange: (key) => {
                    if (key === NO_GROUP) {
                        visitIndex(table, { page: 1 }, { clearGroup: true });
                        return;
                    }
                    visitIndex(table, { group: key, page: 1 });
                }, children: [_jsxs(SelectTrigger, { size: "sm", className: "min-w-36", "aria-label": "Group", children: [_jsx("span", { className: "text-muted-foreground", children: "Group:" }), _jsx(SelectValue, {})] }), _jsxs(SelectContent, { children: [_jsx(SelectItem, { value: NO_GROUP, children: "No grouping" }), groups.map((item) => (_jsx(SelectItem, { value: item.key, children: item.label }, item.key)))] })] }), active && (_jsx(Button, { type: "button", variant: "outline", size: "sm", "aria-pressed": active.dir === 'desc', "aria-label": "Reverse group order", onClick: () => active.dir === 'desc'
                    ? visitIndex(table, { page: 1 }, { clearGroupDir: true })
                    : visitIndex(table, { groupDir: 'desc', page: 1 }), children: active.dir === 'desc' ? 'Z–A' : 'A–Z' }))] }));
}
function DataRows({ table, columns, selectable, selected, toggleRow, }) {
    const span = columns.length + (selectable ? 1 : 0) + 1;
    return table.rows.map((row, index) => (_jsxs(Fragment, { children: [groupTitleBefore(table.rows, index) && (_jsx(TableRow, { "aria-label": `Group ${row.__group?.title ?? ''}`, className: "bg-muted/40 hover:bg-muted/40", children: _jsx(TableCell, { colSpan: span, className: "font-medium", children: row.__group?.title }) })), _jsxs(TableRow, { "data-state": selected.includes(row.id) ? 'selected' : undefined, children: [selectable && (_jsx(TableCell, { children: _jsx(Checkbox, { "aria-label": `Select row ${row.id}`, checked: selected.includes(row.id), onCheckedChange: (checked) => toggleRow(row.id, checked === true) }) })), columns.map((col) => (_jsx(TableCell, { children: _jsx(CellValue, { column: col, row: row }) }, col.key))), _jsx(TableCell, { className: "text-right", children: _jsxs("div", { className: "flex justify-end gap-1", children: [row.abilities.view && (_jsx(Button, { variant: "ghost", size: "sm", asChild: true, children: _jsx(Link, { href: `${table.meta.urls.index}/${row.id}`, children: "View" }) })), row.abilities.update && (_jsx(Button, { variant: "ghost", size: "sm", asChild: true, children: _jsx(Link, { href: `${table.meta.urls.index}/${row.id}/edit`, children: "Edit" }) })), _jsx(ActionBar, { actions: table.meta.actions.filter((action) => row.actions.includes(action.name) || row.disabledActions?.[action.name]), disabledActions: row.disabledActions, recordId: row.id, context: "table", onForbidden: () => refetchTable(table), onRefresh: () => refetchTable(table) })] }) })] })] }, String(row.id))));
}
function SortableHeader({ table, column }) {
    if (!column.sortable)
        return _jsx("span", { children: column.label });
    const isActive = table.sort?.key === column.key;
    const nextDir = isActive && table.sort?.dir === 'asc' ? 'desc' : 'asc';
    const indicator = isActive ? (table.sort?.dir === 'asc' ? ' ↑' : ' ↓') : '';
    return (_jsxs("button", { type: "button", className: "font-medium hover:underline", onClick: () => visitIndex(table, { sort: column.key, dir: nextDir, page: 1 }), children: [column.label, indicator] }));
}
function toolbarVisible(headerCount, showNew) {
    return headerCount > 0 || showNew;
}
/** Attach, and New on an embedded table. Both sit at the end of the filter row. */
function RelationToolbar({ table, embedded }) {
    const headers = table.meta.headerActions ?? [];
    const showNew = embedded && table.meta.abilities.create;
    if (!toolbarVisible(headers.length, showNew))
        return null;
    return (_jsxs("div", { className: "ml-auto flex items-center gap-2", children: [headers.map((action) => (_jsx(ActionButton, { action: action, context: "table", onRefresh: () => refetchTable(table) }, action.name))), _jsx(NewRecordButton, { table: table, show: showNew })] }));
}
function NewRecordButton({ table, show }) {
    if (!show)
        return null;
    return (_jsx(Button, { asChild: true, children: _jsx(Link, { href: table.meta.urls.create, children: "New" }) }));
}
/**
 * The one table renderer. The index page uses it full-size; a relation
 * manager embeds it (`embedded`) under the owner form.
 */
export function ResourceTable({ table, embedded = false, }) {
    const [search, setSearch] = useState(table.search ?? '');
    const debounceRef = useRef(undefined);
    const selectable = table.meta.bulkActions.length > 0;
    const rowIdsKey = table.rows.map((row) => String(row.id)).join(',');
    const [selection, setSelection] = useState({
        key: rowIdsKey,
        ids: [],
    });
    // A selection belongs to one page of row ids. A new page reads as empty
    // without an effect copying the key into state.
    const selected = selection.key === rowIdsKey ? selection.ids : [];
    function updateSelected(update) {
        setSelection((current) => {
            const ids = current.key === rowIdsKey ? current.ids : [];
            return { key: rowIdsKey, ids: update(ids) };
        });
    }
    function toggleRow(id, checked) {
        updateSelected((current) => (checked ? [...current, id] : current.filter((item) => item !== id)));
    }
    function toggleAll(checked) {
        updateSelected(() => (checked ? table.rows.map((row) => row.id) : []));
    }
    function handleSearchChange(value) {
        setSearch(value);
        clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => visitIndex(table, { q: value, page: 1 }), 300);
    }
    const { page, lastPage, total } = table.pagination;
    const onApply = (filters, options) => {
        visitIndex(table, { filter: filters, page: 1 }, options);
    };
    const { visibility, setVisible } = useColumnVisibility(table.meta.prefix, table.resource, table.columns);
    const columns = table.columns.filter((column) => columnShown(column, visibility));
    return (_jsxs("div", { className: "flex flex-col gap-4", children: [!embedded && indexHeading(table), _jsxs("div", { className: "flex flex-col gap-2", children: [_jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx(Input, { placeholder: "Search\u2026", value: search, onChange: (event) => handleSearchChange(event.target.value), className: "max-w-xs" }), _jsx(FilterControls, { table: table, onApply: onApply }), _jsx(GroupControl, { table: table }), _jsx(ColumnPicker, { columns: table.columns, visibility: visibility, onVisibleChange: setVisible }), _jsx(RelationToolbar, { table: table, embedded: embedded })] }), _jsx(ActiveFilterChips, { table: table, onApply: onApply })] }), selected.length > 0 && (_jsxs("div", { className: "flex items-center gap-3 rounded-md border bg-muted/50 px-3 py-2", children: [_jsxs("span", { className: "text-sm text-muted-foreground", children: [selected.length, " selected"] }), table.meta.bulkActions.map((action) => (_jsx(ActionButton, { action: action, recordIds: selected, context: "table", onDone: () => updateSelected(() => []), onRefresh: () => refetchTable(table) }, `${action.name}:${selected.join(',')}`)))] })), _jsx("div", { className: "rounded-md border", children: table.meta.emptyState ? (_jsxs(_Fragment, { children: [_jsx(TableEmptyState, { table: table, onApply: onApply }), _jsx(SummaryStrip, { table: table, columns: columns })] })) : (_jsxs(Table, { children: [_jsx(TableHeader, { children: _jsxs(TableRow, { children: [selectable && (_jsx(TableHead, { className: "w-10", children: _jsx(Checkbox, { "aria-label": "Select all", checked: selected.length > 0 && selected.length === table.rows.length, onCheckedChange: (checked) => toggleAll(checked === true) }) })), columns.map((col) => (_jsx(TableHead, { children: _jsx(SortableHeader, { table: table, column: col }) }, col.key))), _jsx(TableHead, { className: "w-32 text-right", children: "Actions" })] }) }), _jsx(TableBody, { children: _jsx(DataRows, { table: table, columns: columns, selectable: selectable, selected: selected, toggleRow: toggleRow }) }), _jsx(SummaryFooter, { table: table, columns: columns, selectable: selectable })] })) }), _jsxs("div", { className: "flex items-center justify-between text-sm text-muted-foreground", children: [_jsxs("span", { children: [total, " record", total === 1 ? '' : 's', " \u00B7 page ", page, " of ", lastPage] }), _jsxs("div", { className: "flex gap-2", children: [_jsx(Button, { variant: "outline", size: "sm", disabled: page <= 1, onClick: () => visitIndex(table, { page: page - 1 }), children: "Previous" }), _jsx(Button, { variant: "outline", size: "sm", disabled: page >= lastPage, onClick: () => visitIndex(table, { page: page + 1 }), children: "Next" })] })] })] }));
}
