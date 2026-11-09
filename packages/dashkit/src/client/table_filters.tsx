import { X } from 'lucide-react'
import { FilterFormControl } from './form_filter.js'
import { Badge } from './ui/badge.js'
import { Button } from './ui/button.js'
import { Checkbox } from './ui/checkbox.js'
import { Switch } from './ui/switch.js'
import { Input } from './ui/input.js'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover.js'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select.js'
import {
  RELATION_EMPTY_TOKEN,
  relationChoiceLabel,
  useRelationOptions,
  type ListedOption,
} from './relation_search.js'
import type { FilterIndicator, FilterSpec, FilterValue, TableSchema } from './types.js'

const ALL_SENTINEL = '__all__'

/**
 * The one filter-query builder. Index and embedded relation tables both
 * visit with its result. `null` drops a key. `''` keeps a cleared key so a
 * default does not come back. `'reset'` drops every key, which brings
 * defaults back.
 */
export type SerializedFilter = string | string[] | Record<string, string>

export function buildFilterQuery(
  current: Record<string, FilterValue>,
  patch: Record<string, FilterValue | null> | 'reset'
): Record<string, SerializedFilter> {
  if (patch === 'reset') return {}

  const next: Record<string, FilterValue> = { ...current }
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete next[key]
    else next[key] = value
  }

  const query: Record<string, SerializedFilter> = {}
  for (const [key, value] of Object.entries(next)) {
    query[key] = serializeFilterValue(value)
  }
  return query
}

function serializeFilterValue(value: FilterValue): SerializedFilter {
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value
  const record: Record<string, string> = {}
  for (const [field, item] of Object.entries(value)) {
    if (item === null || item === undefined) continue
    record[field] = typeof item === 'boolean' ? (item ? 'true' : 'false') : String(item)
  }
  return record
}

function clearedPatch(spec: FilterSpec): Record<string, FilterValue | null> {
  if (spec.type === 'form' || spec.type === 'dateRange') return { [spec.key]: '' }
  if (spec.default !== undefined) return { [spec.key]: '' }
  return { [spec.key]: null }
}

/**
 * `{ search: true }` is only for a reset, and only Clear filters passes it.
 * Reset filters omits it, so `q` stays. The visit that honors the flag
 * lives in ResourceTable.
 */
export type FilterResetOptions = { search: boolean }

export type FilterVisit = (
  filters: Record<string, SerializedFilter>,
  options?: FilterResetOptions
) => void

/**
 * The one apply path. `'reset'` clears every filter key. Pass
 * `{ search: true }` with that reset to also drop `q`. Anything else
 * ignores the second argument.
 */
export function applyFilters(table: TableSchema, onApply: FilterVisit) {
  return (patch: Record<string, FilterValue | null> | 'reset', options?: FilterResetOptions) => {
    onApply(buildFilterQuery(table.filters, patch), patch === 'reset' ? options : undefined)
  }
}

/** Select, multi-select, ternary, and relation controls. They all visit through `onApply`. */
export function FilterControls({
  table,
  onApply,
}: {
  table: TableSchema
  onApply: FilterVisit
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
 * Chips come from the server. A cleared key (`''`) has no chip. Removing a
 * chip clears that filter, or one field when the chip names `removeField`.
 * Reset drops every filter param, including a chip that cannot be removed,
 * and leaves the search (`q`) in place.
 */
export function ActiveFilterChips({
  table,
  onApply,
}: {
  table: TableSchema
  onApply: FilterVisit
}) {
  const apply = applyFilters(table, onApply)
  const chips = table.filterIndicators

  if (chips.length === 0 && Object.keys(table.filters).length === 0) return null

  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((chip, index) => (
        <Badge key={`${chip.filter}:${chip.removeField ?? ''}:${index}`} variant="secondary" className="gap-1 pr-1">
          <span>{chip.label}</span>
          {chip.removable && (
            <button
              type="button"
              className="rounded-full p-0.5 hover:bg-background"
              aria-label={`Remove ${chip.label} filter`}
              onClick={() => apply(removeIndicator(table, chip))}
            >
              <X className="size-3" />
            </button>
          )}
        </Badge>
      ))}
      <Button variant="ghost" size="sm" onClick={() => apply('reset')}>
        Reset filters
      </Button>
    </div>
  )
}

function removeIndicator(
  table: TableSchema,
  chip: FilterIndicator
): Record<string, FilterValue | null> {
  const spec = table.meta.filters.find((item) => item.key === chip.filter)
  if (!chip.removeField) return spec ? clearedPatch(spec) : { [chip.filter]: null }

  const current = table.filters[chip.filter]
  if (!current || typeof current !== 'object' || Array.isArray(current)) {
    return spec ? clearedPatch(spec) : { [chip.filter]: null }
  }
  return { [chip.filter]: { ...current, [chip.removeField]: '' } }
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
    case 'checkbox':
      return <FilterCheckbox table={table} spec={spec} apply={apply} />
    case 'form':
    case 'dateRange':
      return <FilterFormControl table={table} spec={spec} apply={apply} />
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

function FilterCheckbox({
  table,
  spec,
  apply,
}: {
  table: TableSchema
  spec: Extract<FilterSpec, { type: 'checkbox' }>
  apply: (patch: Record<string, FilterValue | null> | 'reset') => void
}) {
  const checked = table.filters[spec.key] === true
  const control = spec.toggle ? (
    <Switch
      id={`filter-${spec.key}`}
      checked={checked}
      onCheckedChange={(next) => {
        if (next) apply({ [spec.key]: true })
        else apply(clearedPatch(spec))
      }}
    />
  ) : (
    <Checkbox
      id={`filter-${spec.key}`}
      checked={checked}
      onCheckedChange={(next) => {
        if (next === true) apply({ [spec.key]: true })
        else apply(clearedPatch(spec))
      }}
    />
  )

  return (
    <label htmlFor={`filter-${spec.key}`} className="flex items-center gap-2 rounded-md border px-2 py-1 text-sm">
      {control}
      {spec.label}
    </label>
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
  const relation = useRelationOptions(spec.optionsUrl, {
    debounceMs: 300,
    preloaded: spec.preload ? (spec.options ?? []) : undefined,
  })

  const options = mergeRelationOptions(spec, relation.options, selected)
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
    relation.onOpenChange(false)
  }

  return (
    <Popover open={relation.open} onOpenChange={relation.onOpenChange}>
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
            value={relation.query}
            onChange={(event) => relation.onQueryChange(event.target.value)}
            className="mb-2"
          />
        )}
        <div className="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
          {spec.emptyOption && (
            <RelationChoice
              multiple={spec.multiple}
              checked={selected.includes(RELATION_EMPTY_TOKEN)}
              label={spec.emptyOption.label}
              onChoose={(checked) => choose(RELATION_EMPTY_TOKEN, checked)}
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
          {relation.status === 'error' && (
            <p className="px-2 py-1.5 text-sm text-muted-foreground">Couldn't load options.</p>
          )}
          {relation.status !== 'loading' &&
            relation.status !== 'error' &&
            options.length === 0 &&
            !spec.emptyOption && (
              <p className="px-2 py-1.5 text-sm text-muted-foreground">No results.</p>
            )}
          {relation.status === 'loading' && (
            <p className="px-2 py-1.5 text-sm text-muted-foreground">Loading…</p>
          )}
        </div>
        {relation.capped && relation.status !== 'error' && (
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
    if (value === RELATION_EMPTY_TOKEN || byValue.has(value)) continue
    byValue.set(value, relationLabel(spec, value))
  }
  return [...byValue].map(([value, label]) => ({ value, label }))
}

function relationLabel(spec: Extract<FilterSpec, { type: 'relation' }>, value: string): string {
  return relationChoiceLabel(value, spec.selectedLabels, spec.options, spec.emptyOption?.label)
}

function selectedValues(value: FilterValue | undefined): string[] {
  if (Array.isArray(value)) return value.map(String)
  if (typeof value === 'string' && value !== '') return [value]
  return []
}

function optionLabel(spec: Extract<FilterSpec, { type: 'select' }>, value: string): string {
  return spec.options.find((option) => String(option.value) === value)?.label ?? value
}
