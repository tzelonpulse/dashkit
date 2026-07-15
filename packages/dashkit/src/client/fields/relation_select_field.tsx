import { useRef, useState } from 'react'
import { ChevronDownIcon } from 'lucide-react'
import { Button } from '../ui/button'
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '../ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover'
import type { FieldProps, OptionSpec, RelationSelectNode } from '../types'
import { FieldShell } from './field_shell'

function initialOptions(node: RelationSelectNode): OptionSpec[] {
  if (node.value === null || node.value === undefined || node.valueLabel === null) return []
  return [{ value: node.value as OptionSpec['value'], label: node.valueLabel }]
}

export function RelationSelectField({ node, value, error, disabled, onChange }: FieldProps) {
  const relationNode = node as RelationSelectNode
  const [open, setOpen] = useState(false)
  const [options, setOptions] = useState<OptionSpec[]>(() => initialOptions(relationNode))
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  const selected = options.find((option) => String(option.value) === String(value))
  const buttonLabel =
    selected?.label ?? (value === null || value === undefined ? 'Select…' : String(value))

  function handleSearchInput(query: string) {
    if (!relationNode.searchable) return
    if (query.length < relationNode.source.minChars) return
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(async () => {
      const response = await fetch(
        `${relationNode.source.endpoint}?q=${encodeURIComponent(query)}`,
        { headers: { accept: 'application/json' } }
      )
      if (response.ok) setOptions(await response.json())
    }, relationNode.source.debounceMs)
  }

  async function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (nextOpen && options.length <= 1) {
      const response = await fetch(`${relationNode.source.endpoint}?q=`, {
        headers: { accept: 'application/json' },
      })
      if (response.ok) setOptions(await response.json())
    }
  }

  return (
    <FieldShell node={node} error={error}>
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <Button
            id={node.key}
            variant="outline"
            role="combobox"
            aria-expanded={open}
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
              <CommandEmpty>No results.</CommandEmpty>
              {options.map((option) => (
                <CommandItem
                  key={String(option.value)}
                  value={String(option.value)}
                  onSelect={() => {
                    onChange(option.value)
                    setOpen(false)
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
