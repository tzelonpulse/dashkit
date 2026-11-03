import type { LucidModel, ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import type { FilterValue } from './data_source/types.ts'
import { humanize } from './fields.ts'
import type { FilterSpec } from './schema/table_types.ts'
import type { OptionSpec } from './schema/types.ts'

/**
 * Bounds `whereIn` (and the query string) for a multi-select. Extra values
 * past this cap are dropped, in the order they arrived.
 */
export const MULTI_SELECT_VALUE_CAP = 50

/** Query keys ApiSource already uses. A filter with one of these names cannot be forwarded. */
export const API_SOURCE_RESERVED_FILTER_KEYS = ['skip', 'limit', 'q', 'sort', 'dir'] as const

const API_RESERVED = new Set<string>(API_SOURCE_RESERVED_FILTER_KEYS)

type QueryFn<TValue> = (query: ModelQueryBuilderContract<LucidModel>, value: TValue) => void

export interface TernaryFilterOptions {
  trueLabel?: string
  falseLabel?: string
  placeholder?: string
}

/**
 * One filter declaration. `.multiple()` narrows the value to `string[]` and
 * `.query()` is typed with that value, so a callback does not need a cast.
 * Invalid `.default()` / `.multiple()` / `.options()` calls throw before
 * they change the definition.
 */
export class FilterDef<TValue extends FilterValue = FilterValue> {
  labelText?: string
  optionsList: OptionSpec[] = []
  isMultiple = false
  trueLabelText = 'Yes'
  falseLabelText = 'No'
  placeholderText = 'All'
  defaultValue?: TValue
  /** Stored wide so ListParams can carry it without a Lucid type. */
  queryFn?: QueryFn<FilterValue>

  constructor(
    readonly type: 'select' | 'ternary',
    readonly key: string
  ) {}

  label(label: string): this {
    this.labelText = label
    return this
  }

  /**
   * Static options. Select values that are not in this list are dropped
   * when the query string is parsed, and a default must be one of them.
   */
  options(options: OptionSpec[]): this {
    if (this.type !== 'select') {
      throw new Error(`Filter "${this.key}": .options() only applies to select filters.`)
    }
    if (this.defaultValue !== undefined) {
      const problem = defaultProblem(this, options, this.defaultValue)
      if (problem) throw new Error(`Filter "${this.key}": ${problem}`)
    }
    this.optionsList = options
    return this
  }

  /** Select only. Narrows the value (and `.query()` / `.default()`) to `string[]`. */
  multiple(): FilterDef<string[]> {
    if (this.type !== 'select') {
      throw new Error(`Filter "${this.key}": .multiple() only applies to select filters.`)
    }
    if (this.defaultValue !== undefined && !Array.isArray(this.defaultValue)) {
      throw new Error(
        `Filter "${this.key}": .multiple() does not match the string default "${String(this.defaultValue)}". Call .multiple() before .default() and pass a string[].`
      )
    }
    this.isMultiple = true
    return this as unknown as FilterDef<string[]>
  }

  /**
   * Lucid query for this filter. LucidSource runs it inside its own `where`
   * group. ApiSource ignores it and forwards the value.
   */
  query(fn: QueryFn<TValue>): this {
    this.queryFn = fn as QueryFn<FilterValue>
    return this
  }

  /** Applied when the query string does not mention this key. An empty value clears it. */
  default(value: TValue): this {
    const problem = defaultProblem(this, this.optionsList, value)
    if (problem) throw new Error(`Filter "${this.key}": ${problem}`)
    this.defaultValue = normalizeDefault(this, value) as TValue
    return this
  }
}

export const filter = {
  select: (key: string) => new FilterDef<string>('select', key),
  ternary: (key: string, options: TernaryFilterOptions = {}) => {
    const def = new FilterDef<boolean>('ternary', key)
    if (options.trueLabel !== undefined) def.trueLabelText = options.trueLabel
    if (options.falseLabel !== undefined) def.falseLabelText = options.falseLabel
    if (options.placeholder !== undefined) def.placeholderText = options.placeholder
    return def
  },
}

export interface ParsedFilters {
  /** Values for the data source. Cleared and rejected keys are absent. */
  values: Record<string, FilterValue>
  /**
   * Echoed on `TableSchema.filters`. A cleared key is `''` so the client can
   * send it back and keep a default from returning. Rejected values are absent.
   */
  echo: Record<string, FilterValue>
  /** Callbacks for applied keys that declared `.query()`. */
  filterQueries?: Record<string, (query: unknown, value: FilterValue) => void>
}

/**
 * Allow-list and coerce raw query input. `raw` is whatever the query parser
 * produced (`string`, array, or an index-object). Keys that are not declared
 * filters are ignored. A missing key uses the default; a present empty value
 * means the user cleared it.
 */
/** A query-string object of filter values. Anything else is "no filter input". */
export function rawFilterBag(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

export function parseFilterInput(
  defs: FilterDef[],
  raw: Record<string, unknown> | null | undefined
): ParsedFilters {
  const input = raw ?? {}
  const values: Record<string, FilterValue> = {}
  const echo: Record<string, FilterValue> = {}
  const filterQueries: Record<string, (query: unknown, value: FilterValue) => void> = {}

  for (const def of defs) {
    if (!Object.prototype.hasOwnProperty.call(input, def.key)) {
      if (def.defaultValue !== undefined) {
        values[def.key] = def.defaultValue
        echo[def.key] = def.defaultValue
      }
      continue
    }

    const rawValue = input[def.key]
    if (isCleared(rawValue)) {
      echo[def.key] = ''
      continue
    }

    const parsed = coerceFilterValue(def, rawValue)
    if (parsed === undefined) {
      if (def.defaultValue !== undefined) {
        values[def.key] = def.defaultValue
        echo[def.key] = def.defaultValue
      }
      continue
    }

    values[def.key] = parsed
    echo[def.key] = parsed
    if (def.queryFn) {
      const fn = def.queryFn
      filterQueries[def.key] = (query, value) => fn(query as ModelQueryBuilderContract<LucidModel>, value)
    }
  }

  return {
    values,
    echo,
    ...(Object.keys(filterQueries).length > 0 ? { filterQueries } : {}),
  }
}

export function toFilterSpec(def: FilterDef): FilterSpec {
  const label = def.labelText ?? humanize(def.key)
  if (def.type === 'ternary') {
    return {
      type: 'ternary',
      key: def.key,
      label,
      trueLabel: def.trueLabelText,
      falseLabel: def.falseLabelText,
      placeholder: def.placeholderText,
      ...(typeof def.defaultValue === 'boolean' ? { default: def.defaultValue } : {}),
    }
  }

  return {
    type: 'select',
    key: def.key,
    label,
    options: def.optionsList,
    multiple: def.isMultiple,
    ...(typeof def.defaultValue === 'string' || Array.isArray(def.defaultValue)
      ? { default: def.defaultValue }
      : {}),
  }
}

/**
 * Duplicate keys, ApiSource reserved names, and defaults that would not
 * survive parsing. Called from `defineResource` so a bad resource fails
 * when it is defined.
 */
export function assertResourceFilters(defs: FilterDef[], apiSource: boolean): void {
  const seen = new Set<string>()
  for (const def of defs) {
    if (seen.has(def.key)) {
      throw new Error(`Filter "${def.key}" is declared more than once.`)
    }
    seen.add(def.key)

    if (apiSource && API_RESERVED.has(def.key)) {
      throw new Error(
        `Filter "${def.key}" collides with reserved ApiSource parameter "${def.key}" (skip, limit, q, sort, dir).`
      )
    }

    if (def.defaultValue !== undefined) {
      const problem = defaultProblem(def, def.optionsList, def.defaultValue)
      if (problem) throw new Error(`Filter "${def.key}": ${problem}`)
    }
  }
}

function defaultProblem(def: FilterDef, options: OptionSpec[], value: unknown): string | null {
  if (def.type === 'ternary') {
    if (typeof value !== 'boolean') {
      return `ternary default must be a boolean, received ${describe(value)}.`
    }
    return null
  }

  if (def.isMultiple) {
    if (!isStringArray(value)) {
      return `multi-select default must be a string[], received ${describe(value)}.`
    }
    const unique = uniqueStrings(value)
    if (unique.length === 0) return 'multi-select default must not be empty.'
    if (unique.length !== value.length) {
      return 'multi-select default must not contain empty or duplicate values.'
    }
    if (unique.length > MULTI_SELECT_VALUE_CAP) {
      return `multi-select default lists ${unique.length} values, over the limit of ${MULTI_SELECT_VALUE_CAP}.`
    }
    const missing = unique.filter((item) => !optionValues(options).has(item))
    if (missing.length > 0) {
      return `default ${missing.map((item) => `"${item}"`).join(', ')} is not one of the options.`
    }
    return null
  }

  if (typeof value !== 'string') {
    return `select default must be a string, received ${describe(value)}.`
  }
  if (value === '') return 'select default must not be empty.'
  if (!optionValues(options).has(value)) {
    return `default "${value}" is not one of the options.`
  }
  return null
}

function normalizeDefault(def: FilterDef, value: unknown): FilterValue {
  if (def.isMultiple && Array.isArray(value)) return uniqueStrings(value)
  return value as FilterValue
}

function coerceFilterValue(def: FilterDef, raw: unknown): FilterValue | undefined {
  if (def.type === 'ternary') {
    if (raw === true || raw === 'true') return true
    if (raw === false || raw === 'false') return false
    return undefined
  }

  const list = collectValues(raw)
  if (list === null) return undefined
  const allowed = optionValues(def.optionsList)
  const picked = uniqueStrings(list).filter((item) => allowed.has(item)).slice(0, MULTI_SELECT_VALUE_CAP)
  if (picked.length === 0) return undefined
  return def.isMultiple ? picked : picked[0]
}

/** `null` means the shape is not a string, array, or index-object. */
function collectValues(raw: unknown): unknown[] | null {
  if (Array.isArray(raw)) return raw
  if (raw && typeof raw === 'object') {
    const record = raw as Record<string, unknown>
    const keys = Object.keys(record)
    if (!keys.every((key) => /^\d+$/.test(key))) return null
    return keys.sort((left, right) => Number(left) - Number(right)).map((key) => record[key])
  }
  return [raw]
}

function isCleared(raw: unknown): boolean {
  if (raw === '' || raw === null || raw === undefined) return true
  if (Array.isArray(raw)) {
    return raw.every((item) => item === '' || item === null || item === undefined)
  }
  if (typeof raw === 'object') {
    return Object.values(raw as Record<string, unknown>).every(
      (item) => item === '' || item === null || item === undefined
    )
  }
  return false
}

function uniqueStrings(values: unknown[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') continue
    const text = String(value)
    if (text === '' || seen.has(text)) continue
    seen.add(text)
    result.push(text)
  }
  return result
}

function optionValues(options: OptionSpec[]): Set<string> {
  return new Set(options.map((option) => String(option.value)))
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function describe(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'an array'
  return typeof value
}
