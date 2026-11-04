import type { FilterValue } from './data_source/types.ts'
import { humanize } from './fields.ts'
import type { FilterIndicator } from './schema/table_types.ts'
import type { OptionSpec } from './schema/types.ts'

export type { FilterIndicator }

export type IndicatorResult =
  | string
  | Indicator
  | Array<Indicator | false | null | undefined>
  | null
  | false
  | undefined

/**
 * Built by `indicator()` and by the typed callback passed to
 * `.indicateUsing()`. The global helper accepts any field name. The
 * callback's helper only accepts keys of that filter's data.
 */
export class Indicator<TField extends string = string> {
  removeFieldName?: TField
  isRemovable = true

  constructor(readonly label: string) {}

  // fallow-ignore-next-line unused-class-member -- public indicator DSL, called from indicateUsing callbacks
  removeField(name: TField): this {
    this.removeFieldName = name
    return this
  }

  removable(removable: boolean): this {
    this.isRemovable = removable
    return this
  }
}

/** Untyped convenience. Prefer the `indicator` argument of `.indicateUsing()`. */
export function indicator(label: string): Indicator<string> {
  return new Indicator(label)
}

/**
 * What `buildFilterIndicators` reads. Filter classes satisfy this. The
 * helper does not import them, so the DSL file can call it without a cycle.
 */
export interface IndicatorFilter {
  key: string
  type: string
  labelText?: string
  indicatorLabel?: string
  indicatorFn?: (data: unknown, indicate: (label: string) => Indicator<string>) => IndicatorResult
  indicatorFields: readonly string[]
  optionsList?: OptionSpec[]
  trueLabelText?: string
  falseLabelText?: string
  emptyOptionLabel?: string
}

export interface IndicatorState {
  values: Record<string, FilterValue>
  echo: Record<string, FilterValue>
}

/**
 * Chip text for one request. No queries: labels come from the parsed
 * state and the relation lookup that already ran. A throw inside
 * `indicateUsing` is not caught.
 */
export function buildFilterIndicators(
  defs: readonly IndicatorFilter[],
  parsed: IndicatorState,
  relationLabels: Record<string, Record<string, string>>,
  emptyToken: string
): FilterIndicator[] {
  const chips: FilterIndicator[] = []
  for (const def of defs) {
    if (!isIndicatorActive(def, parsed.echo[def.key])) continue
    const data = parsed.values[def.key]
    chips.push(...indicatorsFor(def, data, relationLabels[def.key] ?? {}, emptyToken))
  }
  return chips
}

function isIndicatorActive(def: IndicatorFilter, echo: FilterValue | undefined): boolean {
  if (echo === undefined || echo === '') return false
  if (def.type === 'checkbox') return echo === true
  if (def.type === 'form') return formEchoActive(echo)
  return true
}

function formEchoActive(echo: FilterValue): boolean {
  if (typeof echo !== 'object' || Array.isArray(echo)) return false
  return Object.values(echo).some((item) => item !== '' && item !== null && item !== undefined)
}

function indicatorsFor(
  def: IndicatorFilter,
  data: FilterValue | undefined,
  labels: Record<string, string>,
  emptyToken: string
): FilterIndicator[] {
  if (def.indicatorFn) {
    return normalizeIndicators(def, def.indicatorFn(data, (label) => new Indicator(label)))
  }
  if (def.indicatorLabel !== undefined) {
    return [{ filter: def.key, label: def.indicatorLabel, removable: true }]
  }
  const label = defaultIndicatorLabel(def, data, labels, emptyToken)
  if (!label) return []
  return [{ filter: def.key, label, removable: true }]
}

function normalizeIndicators(def: IndicatorFilter, result: IndicatorResult): FilterIndicator[] {
  if (!result) return []
  const list = Array.isArray(result) ? result : [result]
  const chips: FilterIndicator[] = []
  for (const item of list) {
    if (!item) continue
    if (typeof item === 'string') {
      chips.push({ filter: def.key, label: item, removable: true })
      continue
    }
    assertRemoveField(def, item.removeFieldName)
    chips.push({
      filter: def.key,
      label: item.label,
      removable: item.isRemovable,
      ...(item.removeFieldName !== undefined ? { removeField: item.removeFieldName } : {}),
    })
  }
  return chips
}

function assertRemoveField(def: IndicatorFilter, name: string | undefined): void {
  if (name === undefined) return
  if (def.indicatorFields.includes(name)) return
  throw new Error(
    `Filter "${def.key}": removeField "${name}" is not a field on this filter.`
  )
}

/**
 * The #8 chip strings. Select and relation list option labels. Ternary
 * uses its true/false label. A checkbox with no custom indicator shows
 * the filter label.
 */
function defaultIndicatorLabel(
  def: IndicatorFilter,
  data: FilterValue | undefined,
  labels: Record<string, string>,
  emptyToken: string
): string {
  const name = def.labelText ?? humanize(def.key)
  if (def.type === 'ternary') {
    if (data === true) return `${name}: ${def.trueLabelText ?? 'Yes'}`
    if (data === false) return `${name}: ${def.falseLabelText ?? 'No'}`
    return ''
  }
  if (def.type === 'select' || def.type === 'relation') {
    const values = selectedValues(data)
    if (values.length === 0) return ''
    const rendered = values.map((value) => choiceLabel(def, value, labels, emptyToken))
    return `${name}: ${rendered.join(', ')}`
  }
  if (def.type === 'checkbox') return name
  return ''
}

function choiceLabel(
  def: IndicatorFilter,
  value: string,
  labels: Record<string, string>,
  emptyToken: string
): string {
  if (def.type === 'relation') {
    if (value === emptyToken) return def.emptyOptionLabel ?? 'None'
    if (Object.prototype.hasOwnProperty.call(labels, value)) return labels[value]
    return value
  }
  return def.optionsList?.find((option) => String(option.value) === value)?.label ?? value
}

function selectedValues(value: FilterValue | undefined): string[] {
  if (Array.isArray(value)) return value.map(String)
  if (typeof value === 'string' && value !== '') return [value]
  return []
}
