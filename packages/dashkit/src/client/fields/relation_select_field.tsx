import { ChevronDownIcon } from 'lucide-react'
import { Button } from '../ui/button.js'
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '../ui/command.js'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover.js'
import { useRelationOptions } from '../relation_search.js'
import type { FieldProps, RelationSelectNode } from '../types.js'
import { FieldShell } from './field_shell.js'

export function RelationSelectField({ node, value, error, disabled, onChange }: FieldProps) {
  const relationNode = node as RelationSelectNode
  const relation = useRelationOptions(relationNode.source.endpoint, {
    debounceMs: relationNode.source.debounceMs,
  })

  const selected = relation.options.find((option) => String(option.value) === String(value))
  const buttonLabel =
    selected?.label ??
    (value === null || value === undefined
      ? 'Select…'
      : relationNode.valueLabel ?? String(value))

  function handleSearchInput(query: string) {
    if (!relationNode.searchable) return
    if (query.length < relationNode.source.minChars) return
    relation.onQueryChange(query)
  }

  return (
    <FieldShell node={node} error={error}>
      <Popover open={relation.open} onOpenChange={relation.onOpenChange}>
        <PopoverTrigger asChild>
          <Button
            id={node.key}
            variant="outline"
            role="combobox"
            aria-expanded={relation.open}
            aria-invalid={error ? true : undefined}
            disabled={disabled}
            className="w-full justify-between font-normal"
          >
            {buttonLabel}
            <ChevronDownIcon className="size-4 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) p-0">
          {/* shouldFilter=false: the SERVER filters (SQL or API) — options never ship in bulk */}
          <Command shouldFilter={false}>
            {relationNode.searchable && (
              <CommandInput placeholder="Search…" onValueChange={handleSearchInput} />
            )}
            <CommandList>
              {relation.status === 'error' ? (
                <CommandEmpty>Couldn't load options.</CommandEmpty>
              ) : (
                <CommandEmpty>No results.</CommandEmpty>
              )}
              {relation.status !== 'error' &&
                relation.options.map((option) => (
                  <CommandItem
                    key={String(option.value)}
                    value={String(option.value)}
                    onSelect={() => {
                      onChange(option.value)
                      relation.onOpenChange(false)
                    }}
                  >
                    {option.label}
                  </CommandItem>
                ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </FieldShell>
  )
}
