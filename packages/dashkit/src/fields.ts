import type { OptionSpec } from './schema/types.ts'

export type GetFn = (key: string) => unknown
export type VisiblePredicate = (get: GetFn) => boolean

export type FieldType =
  | 'text'
  | 'textarea'
  | 'select'
  | 'datetime'
  | 'relation-select'
  | 'file'
  | 'checkbox'
  | 'toggle'
  | 'radio'
  | 'checkbox-list'
  | 'hidden'

/**
 * Chainable definition for a single field. This is pure data + server-side
 * closures — nothing here ships to the browser.
 */
export class FieldDef {
  labelText?: string
  spanValue?: number
  isReactive = false
  optionsList?: OptionSpec[]
  visiblePredicate?: VisiblePredicate
  isSearchable = false
  minCharsValue = 1
  debounceMsValue = 250
  acceptList?: string[]
  maxSizeKbValue?: number

  constructor(
    readonly type: FieldType,
    readonly key: string
  ) {}

  label(label: string): this {
    this.labelText = label
    return this
  }

  span(span: number): this {
    this.spanValue = span
    return this
  }

  reactive(): this {
    this.isReactive = true
    return this
  }

  options(options: OptionSpec[]): this {
    this.optionsList = options
    return this
  }

  /** Server-side predicate, evaluated per render — never shipped to the client. */
  visibleWhen(predicate: VisiblePredicate): this {
    this.visiblePredicate = predicate
    return this
  }

  /** relation-select: enable free-text search against source.options() */
  searchable(): this {
    this.isSearchable = true
    return this
  }

  minChars(count: number): this {
    this.minCharsValue = count
    return this
  }

  debounceMs(ms: number): this {
    this.debounceMsValue = ms
    return this
  }

  /** file: accepted mime types, e.g. ['image/png', 'image/jpeg'] */
  accept(mimes: string[]): this {
    this.acceptList = mimes
    return this
  }

  /** file: client-side size hint; the server enforces its own limit */
  maxSizeKb(kb: number): this {
    this.maxSizeKbValue = kb
    return this
  }
}

export interface SectionDef {
  kind: 'section'
  key: string
  label: string
  columns?: number
  children: FormDef[]
}

/**
 * Variable-length nested sub-form (§10). Its value is a clean indexed array
 * of row objects; row identity lives client-side only (sidecar keys).
 */
export class RepeaterDef {
  labelText?: string
  minValue = 0
  maxValue?: number
  isReorderable = false
  itemLabelSpec?: { field: string; fallback: string }

  constructor(
    readonly key: string,
    readonly children: FormDef[]
  ) {}

  label(label: string): this {
    this.labelText = label
    return this
  }

  min(count: number): this {
    this.minValue = count
    return this
  }

  max(count: number): this {
    this.maxValue = count
    return this
  }

  reorderable(): this {
    this.isReorderable = true
    return this
  }

  /** Which child field supplies the row title, with a fallback text */
  itemLabel(fieldKey: string, fallback: string): this {
    this.itemLabelSpec = { field: fieldKey, fallback }
    return this
  }
}

export function repeater(key: string, children: FormDef[]): RepeaterDef {
  return new RepeaterDef(key, children)
}

export type FormDef = FieldDef | SectionDef | RepeaterDef

export const field = {
  text: (key: string) => new FieldDef('text', key),
  textarea: (key: string) => new FieldDef('textarea', key),
  select: (key: string) => new FieldDef('select', key),
  datetime: (key: string) => new FieldDef('datetime', key),
  relation: (key: string) => new FieldDef('relation-select', key),
  file: (key: string) => new FieldDef('file', key),
  checkbox: (key: string) => new FieldDef('checkbox', key),
  toggle: (key: string) => new FieldDef('toggle', key),
  radio: (key: string) => new FieldDef('radio', key),
  checkboxList: (key: string) => new FieldDef('checkbox-list', key),
  /** No visual input — the value rides form state and submits as-is */
  hidden: (key: string) => new FieldDef('hidden', key),
}

export function section(
  label: string,
  options: { key?: string; columns?: number },
  children: FormDef[]
): SectionDef {
  return {
    kind: 'section',
    key: options.key ?? slugify(label),
    label,
    columns: options.columns,
    children,
  }
}

export function humanize(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2') // camelCase → spaced
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

function slugify(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}
