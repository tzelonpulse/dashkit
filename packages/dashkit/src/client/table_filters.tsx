import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Checkbox } from './ui/checkbox'
import { Input } from './ui/input'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select'
import type { FilterSpec, FilterValue, TableSchema } from './types'

type ListedOption = { value: unknown; label: string }

/** Matches `RELATION_OPTIONS_LIMIT`. A full page means the list is capped. */
const RELATION_OPTIONS_CAP = 20
const EMPTY_RELATION_TOKEN = '_none'

const ALL_SENTINEL = '__all__'

/**
 * The one filter-query builder. Index and embedded relation tables both
 * visit with its result. `null` drops a key. `''` keeps a cleared key so a
 * default does not come back. `'reset'` drops every key, which brings
 * defaults back.
 */
export function buildFilterQuery(
  current: Record<string, FilterValue>,
  patch: Record<string, FilterValue | null> | 'reset'
): Record<string, string | string[]> {
  if (patch === 'reset') return {}

  const next: Record<string, FilterValue> = { ...current }
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete next[key]
    else next[key] = value
  }

  const query: Record<string, string | string[]> = {}
  for (const [key, value] of Object.entries(next)) {
    query[key] = typeof value === 'boolean' ? (value ? 'true' : 'false') : value
  }
  return query
}

function clearedPatch(spec: FilterSpec): Record<string, FilterValue | null> {
  if (spec.default !== undefined) return { [spec.key]: '' }
  return { [spec.key]: null }
}

function applyFilters(
  table: TableSchema,
  onApply: (filters: Record<string, string | string[]>) => void
) {
  return (patch: Record<string, FilterValue | null> | 'reset') => {
    onApply(buildFilterQuery(table.filters, patch))
  }
}

/** Select, multi-select, ternary, and relation controls. They all visit through `onApply`. */
export function FilterControls({
  table,
  onApply,
}: {
  table: TableSchema
  onApply: (filters: Record<string, string | string[]>) => void
}) {
  const apply = applyFilters(table, onApply)
  if (table.meta.filters.length === 0) return null
  return (
    <>
      {table.meta.filters.map((spec) => (
        <FilterControl key={spec.key} table={table} spec={spec} apply={apply} />
      ))}
    </>
  )
}

/**
 * One chip per applied filter, from the echo plus `meta.filters` labels.
 * A cleared key (`''`) has no chip. Reset drops every filter param.
 */
export function ActiveFilterChips({
  table,
  onApply,
}: {
  table: TableSchema
  onApply: (filters: Record<string, string | string[]>) => void
}) {
  const apply = applyFilters(table, onApply)
  const chips = table.meta.filters.flatMap((spec) => {
    const value = table.filters[spec.key]
    if (value === undefined || value === '') return []
    const text = chipText(spec, value)
    if (!text) return []
    return [{ spec, text }]
  })

  if (chips.length === 0 && Object.keys(table.filters).length === 0) return null

  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <Badge key={chip.spec.key} variant="secondary" className="gap-1 pr-1">
          <span>{chip.text}</span>
          <button
            type="button"
            className="rounded-full p-0.5 hover:bg-background"
            aria-label={`Remove ${chip.text} filter`}
            onClick={() => apply(clearedPatch(chip.spec))}
          >
            <X className="size-3" />
          </button>
        </Badge>
      ))}
      <Button variant="ghost" size="sm" onClick={() => apply('reset')}>
        Reset filters
      </Button>
    </div>
  )
}

function FilterControl({
  table,
  spec,
  apply,
}: {
  table: TableSchema
  spec: FilterSpec
  apply: (patch: Record<string, FilterValue | null> | 'reset') => void
}) {
  switch (spec.type) {
    case 'select':
      return spec.multiple ? (
        <FilterMultiSelect table={table} spec={spec} apply={apply} />
      ) : (
        <FilterSelect table={table} spec={spec} apply={apply} />
      )
    case 'ternary':
      return <FilterTernary table={table} spec={spec} apply={apply} />
    case 'relation':
      return <FilterRelation table={table} spec={spec} apply={apply} />
    default: {
      const exhaustive: never = spec
      return exhaustive
    }
  }
}

function FilterSelect({
  table,
  spec,
  apply,
}: {
  table: TableSchema
  spec: Extract<FilterSpec, { type: 'select' }>
  apply: (patch: Record<string, FilterValue | null> | 'reset') => void
}) {
  const applied = table.filters[spec.key]
  const value = typeof applied === 'string' && applied !== '' ? applied : ALL_SENTINEL

  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next === ALL_SENTINEL) apply(clearedPatch(spec))
        else apply({ [spec.key]: next })
      }}
    >
      <SelectTrigger size="sm" className="min-w-32">
        <span className="text-muted-foreground">{spec.label}:</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_SENTINEL}>All</SelectItem>
        {spec.options.map((option) => (
          <SelectItem key={String(option.value)} value={String(option.value)}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function FilterMultiSelect({
  table,
  spec,
  apply,
}: {
  table: TableSchema
  spec: Extract<FilterSpec, { type: 'select' }>
  apply: (patch: Record<string, FilterValue | null> | 'reset') => void
}) {
  const selected = selectedValues(table.filters[spec.key])
  const summary =
    selected.length === 0
      ? 'All'
      : selected.map((value) => optionLabel(spec, value)).join(', ')

  function toggle(optionValue: string, checked: boolean) {
    const next = checked
      ? [...selected, optionValue]
      : selected.filter((value) => value !== optionValue)
    if (next.length === 0) apply(clearedPatch(spec))
    else apply({ [spec.key]: next })
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="min-w-32">
          <span className="text-muted-foreground">{spec.label}:</span>
          <span>{summary}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 p-2">
        {spec.options.map((option) => {
          const value = String(option.value)
          return (
            <label
              key={value}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
            >
              <Checkbox
                checked={selected.includes(value)}
                onCheckedChange={(state) => toggle(value, state === true)}
              />
              {option.label}
            </label>
          )
        })}
      </PopoverContent>
    </Popover>
  )
}

function FilterTernary({
  table,
  spec,
  apply,
}: {
  table: TableSchema
  spec: Extract<FilterSpec, { type: 'ternary' }>
  apply: (patch: Record<string, FilterValue | null> | 'reset') => void
}) {
  const applied = table.filters[spec.key]
  const value = applied === true ? 'true' : applied === false ? 'false' : ALL_SENTINEL

  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next === ALL_SENTINEL) apply(clearedPatch(spec))
        else apply({ [spec.key]: next === 'true' })
      }}
    >
      <SelectTrigger size="sm" className="min-w-32">
        <span className="text-muted-foreground">{spec.label}:</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_SENTINEL}>{spec.placeholder}</SelectItem>
        <SelectItem value="true">{spec.trueLabel}</SelectItem>
        <SelectItem value="false">{spec.falseLabel}</SelectItem>
      </SelectContent>
    </Select>
  )
}

function FilterRelation({
  table,
  spec,
  apply,
}: {
  table: TableSchema
  spec: Extract<FilterSpec, { type: 'relation' }>
  apply: (patch: Record<string, FilterValue | null> | 'reset') => void
}) {
  const selected = selectedValues(table.filters[spec.key])
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [fetched, setFetched] = useState<ListedOption[]>(spec.options ?? [])
  const [loading, setLoading] = useState(false)
  const [capped, setCapped] = useState((spec.options?.length ?? 0) >= RELATION_OPTIONS_CAP)

  useEffect(() => {
    if (!open) return
    if (spec.preload && query === '') {
      setFetched(spec.options ?? [])
      setCapped((spec.options?.length ?? 0) >= RELATION_OPTIONS_CAP)
      return
    }

    const handle = setTimeout(async () => {
      setLoading(true)
      try {
        const response = await fetch(`${spec.optionsUrl}?q=${encodeURIComponent(query)}`, {
          headers: { accept: 'application/json' },
        })
        if (!response.ok) return
        const rows = (await response.json()) as ListedOption[]
        setFetched(Array.isArray(rows) ? rows : [])
        setCapped(Array.isArray(rows) && rows.length >= RELATION_OPTIONS_CAP)
      } finally {
        setLoading(false)
      }
    }, query === '' ? 0 : 300)

    return () => clearTimeout(handle)
  }, [open, query, spec.options, spec.optionsUrl, spec.preload])

  const options = mergeRelationOptions(spec, fetched, selected)
  const summary =
    selected.length === 0 ? 'All' : selected.map((value) => relationLabel(spec, value)).join(', ')

  function choose(value: string, checked = true) {
    if (spec.multiple) {
      const next = checked
        ? [...selected.filter((item) => item !== value), value]
        : selected.filter((item) => item !== value)
      if (next.length === 0) apply(clearedPatch(spec))
      else apply({ [spec.key]: next })
      return
    }
    apply({ [spec.key]: value })
    setOpen(false)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery('')
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="min-w-32 max-w-80">
          <span className="text-muted-foreground">{spec.label}:</span>
          <span className="truncate">{summary}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-2">
        {spec.searchable && (
          <Input
            autoFocus
            placeholder={`Search ${spec.label.toLowerCase()}…`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="mb-2"
          />
        )}
        <div className="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
          {spec.emptyOption && (
            <RelationChoice
              multiple={spec.multiple}
              checked={selected.includes(EMPTY_RELATION_TOKEN)}
              label={spec.emptyOption.label}
              onChoose={(checked) => choose(EMPTY_RELATION_TOKEN, checked)}
            />
          )}
          {options.map((option) => {
            const value = String(option.value)
            return (
              <RelationChoice
                key={value}
                multiple={spec.multiple}
                checked={selected.includes(value)}
                label={option.label}
                onChoose={(checked) => choose(value, checked)}
              />
            )
          })}
          {!loading && options.length === 0 && !spec.emptyOption && (
            <p className="px-2 py-1.5 text-sm text-muted-foreground">No results.</p>
          )}
          {loading && <p className="px-2 py-1.5 text-sm text-muted-foreground">Loading…</p>}
        </div>
        {capped && (
          <p className="px-2 pt-2 text-xs text-muted-foreground">Type to search to see more.</p>
        )}
      </PopoverContent>
    </Popover>
  )
}

function RelationChoice({
  multiple,
  checked,
  label,
  onChoose,
}: {
  multiple: boolean
  checked: boolean
  label: string
  onChoose: (checked: boolean) => void
}) {
  if (!multiple) {
    return (
      <button
        type="button"
        role="option"
        aria-selected={checked}
        className="rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
        onClick={() => onChoose(true)}
      >
        {label}
      </button>
    )
  }

  return (
    <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
      <Checkbox checked={checked} onCheckedChange={(state) => onChoose(state === true)} />
      {label}
    </label>
  )
}

function mergeRelationOptions(
  spec: Extract<FilterSpec, { type: 'relation' }>,
  fetched: ListedOption[],
  selected: string[]
): ListedOption[] {
  const byValue = new Map<string, string>()
  for (const option of fetched) byValue.set(String(option.value), option.label)
  for (const value of selected) {
    if (value === EMPTY_RELATION_TOKEN || byValue.has(value)) continue
    byValue.set(value, relationLabel(spec, value))
  }
  return [...byValue].map(([value, label]) => ({ value, label }))
}

function relationLabel(spec: Extract<FilterSpec, { type: 'relation' }>, value: string): string {
  if (value === EMPTY_RELATION_TOKEN) return spec.emptyOption?.label ?? 'None'
  return (
    spec.selectedLabels[value] ??
    spec.options?.find((option) => String(option.value) === value)?.label ??
    value
  )
}

function selectedValues(value: FilterValue | undefined): string[] {
  if (Array.isArray(value)) return value.map(String)
  if (typeof value === 'string' && value !== '') return [value]
  return []
}

function optionLabel(spec: Extract<FilterSpec, { type: 'select' }>, value: string): string {
  return spec.options.find((option) => String(option.value) === value)?.label ?? value
}

function chipText(spec: FilterSpec, value: FilterValue): string {
  switch (spec.type) {
    case 'select': {
      const labels = selectedValues(value).map((item) => optionLabel(spec, item))
      return labels.length > 0 ? `${spec.label}: ${labels.join(', ')}` : ''
    }
    case 'ternary':
      if (value === true) return `${spec.label}: ${spec.trueLabel}`
      if (value === false) return `${spec.label}: ${spec.falseLabel}`
      return ''
    case 'relation': {
      const labels = selectedValues(value).map((item) => relationLabel(spec, item))
      return labels.length > 0 ? `${spec.label}: ${labels.join(', ')}` : ''
    }
    default: {
      const exhaustive: never = spec
      return exhaustive
    }
  }
}
