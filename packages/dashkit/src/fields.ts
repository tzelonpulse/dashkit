import type { OptionSpec } from './schema/types.ts'

export type GetFn = (key: string) => unknown
export type VisiblePredicate = (get: GetFn) => boolean

export type FieldType = 'text' | 'textarea' | 'select' | 'datetime' | 'relation-select'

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
}

export interface SectionDef {
  kind: 'section'
  key: string
  label: string
  columns?: number
  children: FormDef[]
}

export type FormDef = FieldDef | SectionDef

export const field = {
  text: (key: string) => new FieldDef('text', key),
  textarea: (key: string) => new FieldDef('textarea', key),
  select: (key: string) => new FieldDef('select', key),
  datetime: (key: string) => new FieldDef('datetime', key),
  relation: (key: string) => new FieldDef('relation-select', key),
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
  const words = key.replace(/[_-]+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

function slugify(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}
