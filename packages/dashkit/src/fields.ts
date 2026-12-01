import type { BooleanStateColors } from './shared/column_format.ts'
import { assertJsonObject, syncJsonFunction, type JsonObject } from './shared/json.ts'
import { assertColumnColor, assertIconName } from './columns.ts'
import type {
  ComponentPropsOf,
  CustomComponentName,
  CustomEntries,
  CustomFields,
} from '@tzelonpulse/dashkit/types'
import type { ColumnCounts, OptionSpec } from './schema/types.ts'

export type GetFn = (key: string) => unknown
export type VisiblePredicate = (get: GetFn) => boolean

export type FieldType =
  | 'text'
  | 'number'
  | 'textarea'
  | 'select'
  | 'date'
  | 'datetime'
  | 'relation-select'
  | 'file'
  | 'checkbox'
  | 'toggle'
  | 'radio'
  | 'checkbox-list'
  | 'hidden'
  | 'custom'

/**
 * Chainable definition for a single field. This is pure data + server-side
 * closures — nothing here ships to the browser.
 */
export class FieldDef<T extends FieldType = FieldType, N extends string = string> {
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
  /** Used by form filters. Forms ignore it. */
  defaultValue?: unknown
  /** Date fields inside `filter.dateRange({ time: true })` accept a full ISO value. */
  acceptsTime = false
  /** Set by `field.custom` / `entry.custom`. Not a built-in type name. */
  componentName?: string
  /** Plain JSON. Never spread onto the node. */
  customProps?: JsonObject
  /** View page only. Create and edit omit the node. */
  viewOnly = false
  /** View-page value. Synchronous and plain JSON. Not used on create or edit. */
  stateFn?: (row: any) => unknown
  isNullable = false
  trueLabelText?: string
  falseLabelText?: string
  nullLabelText?: string
  booleanColors?: BooleanStateColors

  constructor(
    readonly type: T,
    readonly key: N
  ) {}

  /** Per-field default for a form filter. An empty URL value still clears it. */
  // fallow-ignore-next-line unused-class-member -- public field DSL, called from resources
  default(value: unknown): this {
    this.defaultValue = value
    return this
  }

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

  /**
   * View-page value, from the raw source row. Create and edit keep the
   * serialized field value. The function runs once per record, in memory.
   */
  // fallow-ignore-next-line unused-class-member -- public field DSL, called from resources
  state(fn: (row: any) => unknown): this {
    this.stateFn = syncJsonFunction(fn, `field("${this.key}").state()`)
    return this
  }

  /** Checkbox and toggle: submit true, false, or null. */
  // fallow-ignore-next-line unused-class-member -- public field DSL, called from resources
  nullable(): this {
    this.assertBooleanField('nullable')
    this.isNullable = true
    return this
  }

  // fallow-ignore-next-line unused-class-member -- public field DSL, called from resources
  trueLabel(label: string): this {
    this.assertBooleanField('trueLabel')
    this.trueLabelText = label
    return this
  }

  // fallow-ignore-next-line unused-class-member -- public field DSL, called from resources
  falseLabel(label: string): this {
    this.assertBooleanField('falseLabel')
    this.falseLabelText = label
    return this
  }

  // fallow-ignore-next-line unused-class-member -- public field DSL, called from resources
  nullLabel(label: string): this {
    this.assertBooleanField('nullLabel')
    this.nullLabelText = label
    return this
  }

  // fallow-ignore-next-line unused-class-member -- public field DSL, called from resources
  colors(colors: BooleanStateColors): this {
    this.assertBooleanField('colors')
    for (const [state, color] of Object.entries(colors)) {
      if (color === undefined) continue
      assertColumnColor(color, `field("${this.key}").colors()`, ` for ${state}`)
    }
    this.booleanColors = colors
    return this
  }

  private assertBooleanField(method: string): void {
    if (this.type === 'checkbox' || this.type === 'toggle') return
    throw new Error(
      `field("${this.key}").${method}() is only available on checkbox and toggle fields.`
    )
  }
}

export interface SectionDef {
  kind: 'section'
  key: string
  label: string
  columns?: number | ColumnCounts
  children: FormDef[]
}

export interface TabDef {
  kind: 'tab'
  key: string
  label: string
  icon?: string
  badge?: string | number
  children: FormDef[]
}

export interface TabsDef {
  kind: 'tabs'
  /** Set only when the caller passed `{ key }`. A keyless tabs def stays unset. */
  key?: string
  children: TabDef[]
}

export interface GridDef {
  kind: 'grid'
  key: string
  columns: ColumnCounts
  children: FormDef[]
}

export interface FieldsetDef {
  kind: 'fieldset'
  key: string
  label: string
  columns?: number | ColumnCounts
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

export type FormDef = FieldDef | SectionDef | RepeaterDef | TabsDef | GridDef | FieldsetDef

function named<const N extends string, T extends FieldType>(type: T, name: N) {
  return new FieldDef(type, name)
}

export const field = {
  text: <const N extends string>(name: N) => named('text', name),
  number: <const N extends string>(name: N) => named('number', name),
  textarea: <const N extends string>(name: N) => named('textarea', name),
  select: <const N extends string>(name: N) => named('select', name),
  date: <const N extends string>(name: N) => named('date', name),
  datetime: <const N extends string>(name: N) => named('datetime', name),
  relation: <const N extends string>(name: N) => named('relation-select', name),
  file: <const N extends string>(name: N) => named('file', name),
  checkbox: <const N extends string>(name: N) => named('checkbox', name),
  toggle: <const N extends string>(name: N) => named('toggle', name),
  radio: <const N extends string>(name: N) => named('radio', name),
  checkboxList: <const N extends string>(name: N) => named('checkbox-list', name),
  /** No visual input — the value rides form state and submits as-is */
  hidden: <const N extends string>(name: N) => named('hidden', name),
  /**
   * Registered input. `component` is a name in `CustomFields`, not a built-in
   * `type`. Props stay under `props` and must be plain JSON.
   */
  custom: <K extends CustomComponentName<CustomFields>, const N extends string>(
    component: K,
    key: N,
    props: ComponentPropsOf<CustomFields, K & string>
  ) => customField(component, key, props, false),
}

/**
 * View-page entries. A custom entry is omitted from create and edit.
 * Built-in fields in `form()` are the view entries for those keys; call
 * `.state()` on them when the view value is not the serialized field.
 */
export const entry = {
  custom: <K extends CustomComponentName<CustomEntries>, const N extends string = K & string>(
    component: K,
    key?: N,
    props?: ComponentPropsOf<CustomEntries, K & string>
  ) => {
    const fieldKey = (key ?? (component as unknown as N)) as N
    const value = props === undefined ? {} : props
    return customField(component, fieldKey, value, true)
  },
}

function customField<K extends string, const N extends string>(
  component: K,
  key: N,
  props: object,
  viewOnly: boolean
): FieldDef<'custom', N> {
  const where = viewOnly
    ? `entry.custom("${component}", "${key}")`
    : `field.custom("${component}", "${key}")`
  assertJsonObject(props, where)
  const def = new FieldDef('custom', key)
  def.componentName = component
  def.customProps = props
  def.viewOnly = viewOnly
  return def
}

export function section(
  label: string,
  options: { key?: string; columns?: number | ColumnCounts },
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

/** Only `tab()` values. A tab cannot be declared outside `tabs()`. */
export function tabs(children: TabDef[], options?: { key?: string }): TabsDef {
  return {
    kind: 'tabs',
    ...(options?.key !== undefined ? { key: options.key } : {}),
    children,
  }
}

export function tab(
  label: string,
  children: FormDef[],
  options?: { key?: string; icon?: string; badge?: string | number }
): TabDef {
  if (options?.icon !== undefined) assertIconName(options.icon, `tab("${label}")`)
  return {
    kind: 'tab',
    key: options?.key ?? slugify(label),
    label,
    ...(options?.icon !== undefined ? { icon: options.icon } : {}),
    ...(options?.badge !== undefined ? { badge: options.badge } : {}),
    children,
  }
}

export function grid(
  options: { columns: ColumnCounts; key?: string },
  children: FormDef[]
): GridDef {
  return {
    kind: 'grid',
    key: options.key ?? '',
    columns: options.columns,
    children,
  }
}

export function fieldset(
  label: string,
  children: FormDef[],
  options?: { key?: string; columns?: number | ColumnCounts }
): FieldsetDef {
  return {
    kind: 'fieldset',
    key: options?.key ?? slugify(label),
    label,
    ...(options?.columns !== undefined ? { columns: options.columns } : {}),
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
