import {
  RELATION_OPTIONS_LIMIT,
  type DataSource,
  type FilterValue,
  type RelationLookupOptions,
  type RelationOption,
} from './data_source/types.ts'
import { humanize } from './fields.ts'
import type { FilterSpec } from './schema/table_types.ts'
import type { OptionSpec } from './schema/types.ts'

/**
 * Bounds `whereIn` (and the query string) for a multi-select. Extra values
 * past this cap are dropped, in the order they arrived.
 */
export const MULTI_SELECT_VALUE_CAP = 50

/**
 * URL token for `.emptyOption()`. It is not a real id. An empty
 * `filter[key]=` still means "cleared", which is why this is a word and
 * not an empty string. The token is fixed for this slice.
 */
export const EMPTY_RELATION_TOKEN = '_none'

type QueryFn<TValue> = (query: unknown, value: TValue) => void

/**
 * `Q` is a contravariant brand, so a named query type is not a
 * `FilterDef<FilterValue>`. Helpers that only read keys and values take this.
 */
type WideFilter = FilterDef<any, never>

/**
 * Methods the default relation callback calls. Lucid's query builder has
 * them. The DSL does not import Lucid; ApiSource never runs this callback.
 */
interface DefaultRelationQuery {
  where(column: string, value: string | number): unknown
  whereIn(column: string, values: ReadonlyArray<string | number>): unknown
  whereNull(column: string): unknown
  orWhereIn(column: string, values: ReadonlyArray<string | number>): unknown
}

type RelationKeyType = 'integer' | 'string'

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
 *
 * A relation filter's default query is `where` / `whereIn`, or
 * `whereNull` plus `orWhereIn` when `.emptyOption()` is selected. A custom
 * `.query()` replaces that callback and receives the values as parsed,
 * `_none` included.
 */
export class FilterDef<TValue extends FilterValue = FilterValue, Q = unknown> {
  /**
   * Contravariant brand. A filter that never names `Q` stays `unknown` and
   * is accepted by every source. A named `Q` has to be that source's query.
   * Not set and not read at runtime.
   */
  declare readonly __acceptQuery: (query: Q) => void

  labelText?: string
  optionsList: OptionSpec[] = []
  isMultiple = false
  isSearchable = false
  isPreload = false
  trueLabelText = 'Yes'
  falseLabelText = 'No'
  placeholderText = 'All'
  /** Set by `.emptyOption()`. Undefined means the filter has no empty option. */
  emptyOptionLabel?: string
  optionLabelFn?: (record: any) => string
  optionsQueryFn?: (query: unknown) => void
  /**
   * Stamped from the source's relation config every time the resource's
   * filters are read. Defaults to integer, which is Lucid's increment key.
   */
  relationKeyType: RelationKeyType = 'integer'
  defaultValue?: TValue
  /** Stored wide so ListParams can carry it without a Lucid type. */
  queryFn?: QueryFn<FilterValue>

  constructor(
    readonly type: 'select' | 'ternary' | 'relation',
    readonly key: string
  ) {
    if (type === 'relation') {
      this.queryFn = (query, value) => {
        applyDefaultRelationQuery(query as DefaultRelationQuery, this.key, value, this.relationKeyType)
      }
    }
  }

  label(label: string): this {
    this.labelText = label
    return this
  }

  /**
   * Static options. Select values that are not in this list are dropped
   * when the query string is parsed, and a default must be one of them.
   * Relation filters load options from the source, so this throws.
   */
  options(options: OptionSpec[]): this {
    if (this.type === 'relation') {
      throw new Error(
        `Filter "${this.key}": .options() does not apply to relation filters. Options come from the relation.`
      )
    }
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

  /** Select and relation. Narrows the value (and `.query()` / `.default()`) to `string[]`. */
  multiple(): FilterDef<string[], Q> {
    if (this.type !== 'select' && this.type !== 'relation') {
      throw new Error(`Filter "${this.key}": .multiple() only applies to select and relation filters.`)
    }
    if (this.defaultValue !== undefined && !Array.isArray(this.defaultValue)) {
      throw new Error(
        `Filter "${this.key}": .multiple() does not match the string default "${String(this.defaultValue)}". Call .multiple() before .default() and pass a string[].`
      )
    }
    this.isMultiple = true
    return this as unknown as FilterDef<string[], Q>
  }

  /** Relation only. The dropdown searches `GET /:resource/filter-rel/:key?q=`. */
  searchable(): this {
    this.assertRelation('searchable')
    this.isSearchable = true
    return this
  }

  /** Relation only. The first page of options is embedded in the table schema. */
  preload(): this {
    this.assertRelation('preload')
    this.isPreload = true
    return this
  }

  /**
   * Relation only. Adds a choice that matches rows whose foreign key is
   * null. The URL value is `_none`, which is reserved for every key type.
   * A real id equal to that token cannot be selected.
   */
  emptyOption(label = 'None'): this {
    this.assertRelation('emptyOption')
    this.emptyOptionLabel = label
    return this
  }

  /**
   * Relation only. Requires `supportsLookupCallbacks` on the source.
   * Labels the dropdown and the chip.
   */
  optionLabel(fn: (record: any) => string): this {
    this.assertRelation('optionLabel')
    this.optionLabelFn = fn
    return this
  }

  /**
   * Relation only. Requires `supportsLookupCallbacks` on the source.
   * Scopes the options lookup against the related model, not the resource's
   * query type, so `RelatedQ` is not checked against `QueryOf`. Pass
   * `LucidQuery<typeof Related>`. An omitted argument is `unknown`, not `any`.
   */
  optionsQuery<RelatedQ = unknown>(fn: (query: RelatedQ) => void): this {
    this.assertRelation('optionsQuery')
    this.optionsQueryFn = fn as (query: unknown) => void
    return this
  }

  /**
   * Callback for this filter. `NextQ` defaults to this filter's `Q`.
   * `FilterBuilder` sets `Q` to the resource's query, so an inline callback
   * needs no annotation. The global `filter` export leaves `Q` as `unknown`;
   * pass `LucidQuery<typeof Model>` there. LucidSource runs the callback
   * inside its own `where` group. ApiSource ignores it and forwards the value.
   * On a relation filter this replaces the generated `whereNull` / `whereIn`.
   */
  query<NextQ = Q>(fn: (query: NextQ, value: TValue) => void): FilterDef<TValue, NextQ> {
    this.queryFn = fn as QueryFn<FilterValue>
    return this as unknown as FilterDef<TValue, NextQ>
  }

  /** Applied when the query string does not mention this key. An empty value clears it. */
  default(value: TValue): this {
    const problem = defaultProblem(this, this.optionsList, value)
    if (problem) throw new Error(`Filter "${this.key}": ${problem}`)
    this.defaultValue = normalizeDefault(this, value) as TValue
    return this
  }

  private assertRelation(method: string): void {
    if (this.type !== 'relation') {
      throw new Error(`Filter "${this.key}": .${method}() only applies to relation filters.`)
    }
  }
}

/** Factories whose `.query()` callback is typed as `Q`. */
export interface FilterBuilder<Q> {
  select(key: string): FilterDef<string, Q>
  ternary(key: string, options?: TernaryFilterOptions): FilterDef<boolean, Q>
  relation(key: string): FilterDef<string, Q>
}

function makeFilterBuilder<Q>(): FilterBuilder<Q> {
  return {
    select: (key) => new FilterDef<string, Q>('select', key),
    ternary(key, options = {}) {
      const def = new FilterDef<boolean, Q>('ternary', key)
      if (options.trueLabel !== undefined) def.trueLabelText = options.trueLabel
      if (options.falseLabel !== undefined) def.falseLabelText = options.falseLabel
      if (options.placeholder !== undefined) def.placeholderText = options.placeholder
      return def
    },
    relation: (key) => new FilterDef<string, Q>('relation', key),
  }
}

/**
 * `Q` is `unknown`. Use this for a filter declared outside `defineResource`,
 * and pass `LucidQuery` to `.query()` when the callback needs a builder.
 * Inside `defineResource`, take the `filter` argument instead: its `Q` is
 * the resource's source.
 */
export const filter: FilterBuilder<unknown> = makeFilterBuilder()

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

export interface ResolvedRelationFilters {
  /** Labels for ids that survived the lookup, keyed by filter key then id. */
  selectedLabels: Record<string, Record<string, string>>
  /** First page of options for filters that called `.preload()`. */
  preloaded: Record<string, RelationOption[]>
}

/** A query-string object of filter values. Anything else is "no filter input". */
export function rawFilterBag(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

/**
 * Allow-list and coerce raw query input. `raw` is whatever the query parser
 * produced (`string`, array, or an index-object). Keys that are not declared
 * filters are ignored. A missing key uses the default; a present empty value
 * means the user cleared it.
 *
 * Relation values are shape-checked here and nothing else: a string or a
 * list of strings, the `_none` token when `.emptyOption()` is set, the
 * 50-value cap, and the relation key type. Existence and `.optionsQuery()`
 * scope are `resolveRelationFilters`, which runs before `list()`.
 */
export function parseFilterInput(
  defs: WideFilter[],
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
      filterQueries[def.key] = (query, value) => fn(query, value)
    }
  }

  return {
    values,
    echo,
    ...(Object.keys(filterQueries).length > 0 ? { filterQueries } : {}),
  }
}

/**
 * One lookup per relation filter that has selected ids, plus one capped
 * query per preloaded filter. Both run together, and both finish before
 * `list()`, because a missing or out-of-scope id is removed from `values`
 * and from the echo. `null` from `optionLabels` means the source cannot
 * check the id. The value stays, and the client shows the picked label
 * or the raw id.
 */
export interface LookupLogger {
  error(data: unknown, message?: string): void
}

export async function resolveRelationFilters(
  defs: WideFilter[],
  parsed: ParsedFilters,
  source: DataSource<any>,
  logger?: LookupLogger
): Promise<ResolvedRelationFilters> {
  const selectedLabels: Record<string, Record<string, string>> = {}
  const preloaded: Record<string, RelationOption[]> = {}
  const tasks: Promise<void>[] = []
  const failed = new Set<string>()
  const labelResults = new Map<
    string,
    { map: Map<string, string> | null; all: string[]; ids: string[] }
  >()
  const preloadResults = new Map<string, RelationOption[]>()

  function noteFailure(key: string, error: unknown) {
    failed.add(key)
    logger?.error({ err: error, filter: key }, 'dashkit: relation filter lookup failed')
  }

  for (const def of defs) {
    if (def.type !== 'relation') continue
    selectedLabels[def.key] = {}
    const lookup = lookupOptions(def)

    if (def.isPreload && source.options) {
      tasks.push(
        source
          .options(def.key, '', { ...lookup, limit: RELATION_OPTIONS_LIMIT })
          .then((rows) => {
            preloadResults.set(def.key, rows)
          })
          .catch((error: unknown) => {
            noteFailure(def.key, error)
          })
      )
    }

    const raw = parsed.values[def.key]
    if (raw === undefined || typeof raw === 'boolean') continue
    const all: string[] = Array.isArray(raw) ? raw : [raw]
    const ids = all.filter((item) => item !== EMPTY_RELATION_TOKEN)
    if (ids.length === 0 || !source.optionLabels) continue

    tasks.push(
      source
        .optionLabels(def.key, ids, lookup)
        .then((map) => {
          labelResults.set(def.key, { map, all, ids })
        })
        .catch((error: unknown) => {
          noteFailure(def.key, error)
        })
    )
  }

  await Promise.all(tasks)

  for (const def of defs) {
    if (def.type !== 'relation') continue
    if (failed.has(def.key)) continue

    const labels = labelResults.get(def.key)
    if (labels?.map) {
      const keptIds = new Set<string>()
      const resolved: Record<string, string> = {}
      for (const id of labels.ids) {
        if (!labels.map.has(id)) continue
        resolved[id] = labels.map.get(id) ?? ''
        keptIds.add(id)
      }
      const ordered = labels.all.filter((item) => item === EMPTY_RELATION_TOKEN || keptIds.has(item))
      writeRelationValue(def, parsed, ordered)
      selectedLabels[def.key] = resolved
    }

    const rows = preloadResults.get(def.key)
    if (rows) preloaded[def.key] = rows
  }

  return { selectedLabels, preloaded }
}

export interface FilterSpecContext {
  optionsUrl?: string
  selectedLabels?: Record<string, string>
  preloadedOptions?: RelationOption[]
}

export function toFilterSpec(def: WideFilter, context: FilterSpecContext = {}): FilterSpec {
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

  if (def.type === 'relation') {
    return {
      type: 'relation',
      key: def.key,
      label,
      multiple: def.isMultiple,
      searchable: def.isSearchable,
      preload: def.isPreload,
      ...(def.emptyOptionLabel !== undefined ? { emptyOption: { label: def.emptyOptionLabel } } : {}),
      optionsUrl: context.optionsUrl ?? '',
      ...(def.isPreload ? { options: context.preloadedOptions ?? [] } : {}),
      selectedLabels: context.selectedLabels ?? {},
      ...(typeof def.defaultValue === 'string' || Array.isArray(def.defaultValue)
        ? { default: def.defaultValue }
        : {}),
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
 * Copy each relation filter's key type off the source. `filters()` builds
 * new definitions on every call, so this has to run every time, not only
 * when the resource is defined.
 */
export function stampRelationFilters(defs: WideFilter[], source: DataSource<any>): WideFilter[] {
  for (const def of defs) {
    if (def.type !== 'relation') continue
    if (source.hasRelation?.(def.key)) {
      def.relationKeyType = source.relationKeyType?.(def.key) ?? 'integer'
    }
  }
  return defs
}

/**
 * Duplicate keys, ApiSource reserved names, relation config, and defaults
 * that would not survive parsing. Called from `defineResource` so a bad
 * resource fails when it is defined. A throw leaves every filter as the
 * failing call left it.
 */
export function assertResourceFilters(defs: WideFilter[], source: DataSource<any>): void {
  stampRelationFilters(defs, source)
  const reserved = new Set(source.reservedFilterKeys ?? [])
  const seen = new Set<string>()
  for (const def of defs) {
    if (seen.has(def.key)) {
      throw new Error(`Filter "${def.key}" is declared more than once.`)
    }
    seen.add(def.key)

    if (reserved.has(def.key)) {
      throw new Error(
        `Filter "${def.key}" collides with reserved source parameter "${def.key}" (${[...reserved].join(', ')}).`
      )
    }

    if (def.type === 'relation') {
      if (!source.hasRelation?.(def.key)) {
        throw new Error(
          `Filter "${def.key}": no relation configured for "${def.key}". Add it to the source's relations config.`
        )
      }
      if (def.optionsQueryFn && source.supportsLookupCallbacks !== true) {
        throw new Error(
          `Filter "${def.key}": .optionsQuery() requires supportsLookupCallbacks on the source. ApiSource loads options from /rel/${def.key}.`
        )
      }
      if (def.optionLabelFn && source.supportsLookupCallbacks !== true) {
        throw new Error(
          `Filter "${def.key}": .optionLabel() requires supportsLookupCallbacks on the source. ApiSource uses the label from /rel/${def.key}.`
        )
      }
      if (def.defaultValue !== undefined) {
        const problem = relationDefaultKeyProblem(def)
        if (problem) throw new Error(`Filter "${def.key}": ${problem}`)
      }
    }

    if (def.defaultValue !== undefined) {
      const problem = defaultProblem(def, def.optionsList, def.defaultValue)
      if (problem) throw new Error(`Filter "${def.key}": ${problem}`)
    }
  }
}

/**
 * `whereNull` and `orWhereIn` share the callback's own group. LucidSource
 * wraps the callback in `where`, so the `or` cannot escape into search or
 * another filter. `_none` alone is just `whereNull`.
 */
function applyDefaultRelationQuery(
  query: DefaultRelationQuery,
  key: string,
  value: FilterValue,
  keyType: RelationKeyType
): void {
  const list = Array.isArray(value) ? value.map(String) : [String(value)]
  const wantsNull = list.includes(EMPTY_RELATION_TOKEN)
  const ids = list
    .filter((item) => item !== EMPTY_RELATION_TOKEN)
    .map((item) => (keyType === 'integer' ? Number(item) : item))

  if (!wantsNull && ids.length === 0) return

  if (wantsNull) {
    query.whereNull(key)
    if (ids.length > 0) query.orWhereIn(key, ids)
    return
  }

  if (ids.length === 1) {
    query.where(key, ids[0] as string | number)
    return
  }

  query.whereIn(key, ids)
}

function lookupOptions(def: WideFilter): RelationLookupOptions {
  return {
    ...(def.optionsQueryFn ? { scope: def.optionsQueryFn } : {}),
    ...(def.optionLabelFn ? { label: def.optionLabelFn } : {}),
  }
}

function writeRelationValue(def: WideFilter, parsed: ParsedFilters, kept: string[]): void {
  if (kept.length === 0) {
    delete parsed.values[def.key]
    delete parsed.echo[def.key]
    if (parsed.filterQueries) {
      delete parsed.filterQueries[def.key]
      if (Object.keys(parsed.filterQueries).length === 0) delete parsed.filterQueries
    }
    return
  }

  const next = def.isMultiple ? kept : kept[0]
  parsed.values[def.key] = next
  parsed.echo[def.key] = next
}

function defaultProblem(def: WideFilter, options: OptionSpec[], value: unknown): string | null {
  if (def.type === 'ternary') {
    if (typeof value !== 'boolean') {
      return `ternary default must be a boolean, received ${describe(value)}.`
    }
    return null
  }

  if (def.type === 'relation') {
    return relationDefaultProblem(def, value)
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

function relationDefaultProblem(def: WideFilter, value: unknown): string | null {
  const allowNone = def.emptyOptionLabel !== undefined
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
    for (const item of unique) {
      if (item === EMPTY_RELATION_TOKEN && !allowNone) {
        return `default "${EMPTY_RELATION_TOKEN}" is the reserved empty-relation token. Call .emptyOption() before using it.`
      }
    }
    return null
  }

  if (typeof value !== 'string') {
    return `relation default must be a string, received ${describe(value)}.`
  }
  if (value === '') return 'relation default must not be empty.'
  if (value === EMPTY_RELATION_TOKEN && !allowNone) {
    return `default "${EMPTY_RELATION_TOKEN}" is the reserved empty-relation token. Call .emptyOption() before using it.`
  }
  return null
}

/** Key shape is checked when the resource is defined, after the source stamps `relationKeyType`. */
function relationDefaultKeyProblem(def: WideFilter): string | null {
  const value = def.defaultValue
  const allowNone = def.emptyOptionLabel !== undefined
  const items = Array.isArray(value) ? value : [value]
  for (const item of items) {
    if (typeof item !== 'string') continue
    const problem = relationTokenProblem(item, def.relationKeyType, allowNone)
    if (problem) return problem
  }
  return null
}

function relationTokenProblem(value: string, keyType: RelationKeyType, allowNone: boolean): string | null {
  if (value === EMPTY_RELATION_TOKEN) {
    if (allowNone) return null
    return `default "${EMPTY_RELATION_TOKEN}" is the reserved empty-relation token. Call .emptyOption() before using it.`
  }
  if (keyType === 'integer' && !/^\d+$/.test(value)) {
    return `default "${value}" is not an integer id.`
  }
  return null
}

function normalizeDefault(def: WideFilter, value: unknown): FilterValue {
  if (def.isMultiple && Array.isArray(value)) return uniqueStrings(value)
  return value as FilterValue
}

function coerceFilterValue(def: WideFilter, raw: unknown): FilterValue | undefined {
  if (def.type === 'ternary') {
    if (raw === true || raw === 'true') return true
    if (raw === false || raw === 'false') return false
    return undefined
  }

  if (def.type === 'relation') return coerceRelationValue(def, raw)

  const list = collectValues(raw)
  if (list === null) return undefined
  const allowed = optionValues(def.optionsList)
  const picked = uniqueStrings(list).filter((item) => allowed.has(item)).slice(0, MULTI_SELECT_VALUE_CAP)
  if (picked.length === 0) return undefined
  return def.isMultiple ? picked : picked[0]
}

function coerceRelationValue(def: WideFilter, raw: unknown): FilterValue | undefined {
  const list = collectValues(raw)
  if (list === null) return undefined
  const allowNone = def.emptyOptionLabel !== undefined
  const picked: string[] = []
  for (const item of uniqueStrings(list)) {
    if (picked.length >= MULTI_SELECT_VALUE_CAP) break
    // `_none` is reserved for every key type. Strip it before the key-type
    // check and before any whereIn, so a real id of `_none` cannot be selected.
    if (item === EMPTY_RELATION_TOKEN) {
      if (allowNone) picked.push(item)
      continue
    }
    if (!relationIdFits(item, def.relationKeyType)) continue
    picked.push(item)
  }
  if (picked.length === 0) return undefined
  return def.isMultiple ? picked : picked[0]
}

function relationIdFits(value: string, keyType: RelationKeyType): boolean {
  if (keyType === 'integer') return /^\d+$/.test(value)
  return true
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
