import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { ChevronDownIcon } from 'lucide-react';
import { Button } from '../ui/button.js';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList, } from '../ui/command.js';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover.js';
import { useRelationOptions } from '../relation_search.js';
import { FieldShell } from './field_shell.js';
export function RelationSelectField({ node, value, error, disabled, onChange }) {
    const relationNode = node;
    const relation = useRelationOptions(relationNode.source.endpoint, {
        debounceMs: relationNode.source.debounceMs,
    });
    const selected = relation.options.find((option) => String(option.value) === String(value));
    const buttonLabel = selected?.label ??
        (value === null || value === undefined
            ? 'Select…'
            : relationNode.valueLabel ?? String(value));
    function handleSearchInput(query) {
        if (!relationNode.searchable)
            return;
        if (query.length < relationNode.source.minChars)
            return;
        relation.onQueryChange(query);
    }
    return (_jsx(FieldShell, { node: node, error: error, children: _jsxs(Popover, { open: relation.open, onOpenChange: relation.onOpenChange, children: [_jsx(PopoverTrigger, { asChild: true, children: _jsxs(Button, { id: node.key, variant: "outline", role: "combobox", "aria-expanded": relation.open, "aria-invalid": error ? true : undefined, disabled: disabled, className: "w-full justify-between font-normal", children: [buttonLabel, _jsx(ChevronDownIcon, { className: "size-4 opacity-50" })] }) }), _jsx(PopoverContent, { className: "w-(--radix-popover-trigger-width) p-0", children: _jsxs(Command, { shouldFilter: false, children: [relationNode.searchable && (_jsx(CommandInput, { placeholder: "Search\u2026", onValueChange: handleSearchInput })), _jsxs(CommandList, { children: [relation.status === 'error' ? (_jsx(CommandEmpty, { children: "Couldn't load options." })) : (_jsx(CommandEmpty, { children: "No results." })), relation.status !== 'error' &&
                                        relation.options.map((option) => (_jsx(CommandItem, { value: String(option.value), onSelect: () => {
                                                onChange(option.value);
                                                relation.onOpenChange(false);
                                            }, children: option.label }, String(option.value))))] })] }) })] }) }));
}
