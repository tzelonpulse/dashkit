import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Columns3 } from 'lucide-react';
import { Button } from './ui/button.js';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger, } from './ui/dropdown-menu.js';
/**
 * Toolbar picker. Only `.toggleable()` columns are listed. The menu stays
 * open so several columns can be changed together.
 */
export function ColumnPicker({ columns, visibility, onVisibleChange, }) {
    const toggleable = columns.filter((column) => column.toggleable);
    if (toggleable.length === 0)
        return null;
    return (_jsxs(DropdownMenu, { children: [_jsx(DropdownMenuTrigger, { asChild: true, children: _jsxs(Button, { type: "button", variant: "outline", size: "sm", children: [_jsx(Columns3, {}), "Columns"] }) }), _jsx(DropdownMenuContent, { align: "end", className: "w-56", children: toggleable.map((column) => (_jsx(DropdownMenuCheckboxItem, { checked: visibility[column.key] === true, onCheckedChange: (checked) => onVisibleChange(column.key, checked === true), onSelect: (event) => event.preventDefault(), children: column.label }, column.key))) })] }));
}
