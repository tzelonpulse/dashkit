// The `.js` suffix is required. lucide-react ships `dynamic.js` but no `exports`
// map, and NodeNext will not resolve the bare `lucide-react/dynamic` subpath.
// `iconNames` is the name list only. The icon components stay behind dynamic
// import() and are not loaded when this module evaluates.
import { iconNames } from 'lucide-react/dynamic.js'
import type { IconName } from 'lucide-react/dynamic.js'
import type {
  BadgeColumnFormat,
  BooleanColumnFormat,
  ColumnColor,
  ColumnColorName,
  ColumnKind,
  IconColumnFormat,
  ImageColumnFormat,
  MoneyColumnFormat,
  NumberColumnFormat,
} from './schema/table_types.ts'
import {
  defineColumnFormatter,
  moneyFormatOptions,
  numberFormatOptions,
} from './shared/column_format.ts'
import { assertJsonObject, syncJsonFunction, type JsonObject } from './shared/json.ts'
import type { Summarizer } from './summaries.ts'
import type {
  ComponentPropsOf,
  CustomColumns,
  CustomComponentName,
} from '@tzelonpulse/dashkit/types'

export type {
  BadgeColumnFormat,
  ColumnColor,
  ColumnColorName,
  ColumnKind,
  IconColumnFormat,
  ImageColumnFormat,
  MoneyColumnFormat,
  NumberColumnFormat,
}

export type { IconName }

const LUCIDE_ICON_NAMES: ReadonlySet<string> = new Set(iconNames)

/**
 * The one Lucide name check. `.icon()` and `defineResource` both call it,
 * so there is a single `iconNames` set. `suffix` sits between the name and
 * the period (` for value "public"`).
 */
export function assertIconName(name: string, where: string, suffix = ''): void {
  if (LUCIDE_ICON_NAMES.has(name)) return
  throw new Error(
    `${where} has an unknown icon "${String(name)}"${suffix}. Use a Lucide icon name such as "globe".`
  )
}

const COLUMN_COLOR_NAMES = [
  'gray',
  'primary',
  'success',
  'warning',
  'danger',
  'info',
] as const satisfies readonly ColumnColorName[]

const COLUMN_COLOR_NAME_SET: ReadonlySet<string> = new Set(COLUMN_COLOR_NAMES)
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

export function assertColumnColor(color: string, where: string, suffix = ''): void {
  if (COLUMN_COLOR_NAME_SET.has(color) || HEX_COLOR.test(color)) return
  throw new Error(
    `${where} has an invalid color "${color}"${suffix}. Use gray, primary, success, warning, danger, info, or a hex color such as "#7c3aed".`
  )
}

function assertColumnColors(
  columnKey: string,
  method: 'badge' | 'icon',
  colors: Record<string, ColumnColor> | undefined
): void {
  if (!colors) return
  for (const [value, color] of Object.entries(colors)) {
    assertColumnColor(color, `column("${columnKey}").${method}()`, ` for value "${value}"`)
  }
}

function stateSortMessage(key: string): string {
  return `column("${key}").sortable() needs a source key because .state() replaced the column value. Pass the source column, for example .sortable("name").`
}

export type ColumnFormat =
  | BadgeColumnFormat
  | BooleanColumnFormat
  | NumberColumnFormat
  | MoneyColumnFormat
  | IconColumnFormat
  | ImageColumnFormat

/** The only place image size and rounding defaults are chosen. */
export const DEFAULT_IMAGE_FORMAT: ImageColumnFormat = { size: 40, rounded: false }

/**
 * What a column is. Kind setters replace the whole spec, so the last call
 * wins and `format` always matches `kind`.
 */
export type ColumnSpec =
  | { kind: 'text' }
  | { kind: 'datetime' }
  | { kind: 'boolean'; format?: BooleanColumnFormat }
  | { kind: 'custom'; component: string; props: JsonObject }
  | { kind: 'badge'; format?: BadgeColumnFormat }
  | { kind: 'number'; format: NumberColumnFormat }
  | { kind: 'money'; format: MoneyColumnFormat }
  | { kind: 'icon'; format: IconColumnFormat }
  | { kind: 'image'; format: ImageColumnFormat }

/**
 * Chainable definition for one table column — pure data, like FieldDef.
 * Kind setters are exclusive: the last one wins and replaces `format`.
 */
export class ColumnDef {
  labelText?: string
  isSortable = false
  /** Set only by `.sortable('sourceKey')`. A `.state()` column has no default. */
  sortSourceKey?: string
  /** Per-row value from the raw source row. Not copied onto the column. */
  stateFn?: (row: any) => unknown
  spec: ColumnSpec = { kind: 'text' }
  /**
   * Set by `.toggleable()`. Copied onto the column. The name is not
   * `toggleable`, because that is the method.
   */
  toggleableSpec?: { hiddenByDefault: boolean }
  /** Set by `.summarize()`. Not copied onto the column. */
  summarizers?: Summarizer[]

  constructor(readonly key: string) {}

  get kind(): ColumnKind {
    return this.spec.kind
  }

  get format(): ColumnFormat | undefined {
    return 'format' in this.spec ? this.spec.format : undefined
  }

  label(label: string): this {
    this.labelText = label
    return this
  }

  /**
   * Clickable header. A `.state()` column has to name the source key,
   * because the cell value is not a column the source can sort.
   */
  sortable(sourceKey?: string): this {
    if (sourceKey !== undefined && sourceKey.trim() === '') {
      throw new Error(
        `column("${this.key}").sortable() needs a source key. Pass the source column, for example .sortable("name").`
      )
    }
    if (this.stateFn && sourceKey === undefined) throw new Error(stateSortMessage(this.key))
    this.isSortable = true
    this.sortSourceKey = sourceKey
    return this
  }

  /**
   * Cell value for each row of the current page. Synchronous plain JSON.
   * It does not run a query. `.sortable()` with no key throws.
   */
  state(fn: (row: any) => unknown): this {
    if (this.isSortable && this.sortSourceKey === undefined) {
      throw new Error(stateSortMessage(this.key))
    }
    this.stateFn = syncJsonFunction(fn, `column("${this.key}").state()`)
    return this
  }

  badge(options?: { colors?: Record<string, ColumnColor> }): this {
    assertColumnColors(this.key, 'badge', options?.colors)
    this.spec = options?.colors
      ? { kind: 'badge', format: { colors: options.colors } }
      : { kind: 'badge' }
    return this
  }

  boolean(): this {
    this.spec = { kind: 'boolean' }
    return this
  }

  // fallow-ignore-next-line unused-class-member -- public column DSL, called from resources
  trueLabel(label: string): this {
    return this.withBooleanFormat('trueLabel', { trueLabel: label })
  }

  // fallow-ignore-next-line unused-class-member -- public column DSL, called from resources
  falseLabel(label: string): this {
    return this.withBooleanFormat('falseLabel', { falseLabel: label })
  }

  // fallow-ignore-next-line unused-class-member -- public column DSL, called from resources
  nullLabel(label: string): this {
    return this.withBooleanFormat('nullLabel', { nullLabel: label })
  }

  // fallow-ignore-next-line unused-class-member -- public column DSL, called from resources
  colors(colors: { true?: ColumnColor; false?: ColumnColor; null?: ColumnColor }): this {
    for (const [state, color] of Object.entries(colors)) {
      if (color === undefined) continue
      assertColumnColor(color, `column("${this.key}").colors()`, ` for ${state}`)
    }
    return this.withBooleanFormat('colors', { colors })
  }

  /**
   * Registered cell. `component` is a name in `CustomColumns`, not a built-in
   * kind. Props are stored once on the column.
   */
  custom<K extends CustomComponentName<CustomColumns>>(
    component: K,
    props?: ComponentPropsOf<CustomColumns, K & string>
  ): this {
    const value = props === undefined ? {} : props
    assertJsonObject(value, `column("${this.key}").custom("${String(component)}")`)
    this.spec = { kind: 'custom', component: String(component), props: value }
    return this
  }

  number(options?: { decimals?: number; locale?: string }): this {
    const format: NumberColumnFormat = {}
    if (options?.decimals !== undefined) format.decimals = options.decimals
    if (options?.locale !== undefined) format.locale = options.locale
    defineColumnFormatter(this.key, 'number', format.locale, numberFormatOptions(format))
    this.spec = { kind: 'number', format }
    return this
  }

  money(currency: string, options?: { locale?: string }): this {
    if (typeof currency !== 'string' || currency.trim() === '') {
      throw new Error(
        `column("${this.key}").money() has an invalid currency "${String(currency)}". Use an ISO 4217 code such as "USD".`
      )
    }
    const format: MoneyColumnFormat = { currency }
    if (options?.locale !== undefined) format.locale = options.locale
    defineColumnFormatter(this.key, 'money', format.locale, moneyFormatOptions(format))
    this.spec = { kind: 'money', format }
    return this
  }

  icon(options: { map: Record<string, IconName>; colors?: Record<string, ColumnColor> }): this {
    for (const [value, name] of Object.entries(options.map)) {
      assertIconName(name, `column("${this.key}").icon()`, ` for value "${value}"`)
    }
    assertColumnColors(this.key, 'icon', options.colors)
    this.spec = {
      kind: 'icon',
      format: {
        map: options.map,
        ...(options.colors ? { colors: options.colors } : {}),
      },
    }
    return this
  }

  /**
   * Thumbnail. `size` defaults to 40 and `rounded` to false
   * (`DEFAULT_IMAGE_FORMAT`). The server resolves stored keys to file URLs
   * in `buildTable`; this only records how the client should draw the image.
   */
  image(options?: { size?: number; rounded?: boolean }): this {
    this.spec = {
      kind: 'image',
      format: {
        size: options?.size ?? DEFAULT_IMAGE_FORMAT.size,
        rounded: options?.rounded ?? DEFAULT_IMAGE_FORMAT.rounded,
      },
    }
    return this
  }

  dateTime(): this {
    this.spec = { kind: 'datetime' }
    return this
  }

  /**
   * Summaries over the filtered query, not the current page. `sum` and
   * `avg` require `.number()` or `.money()`. Two summarizers of the same
   * kind throw from `defineResource`. A `.state()` column throws too.
   */
  summarize(summarizers: Summarizer[]): this {
    this.summarizers = summarizers
    return this
  }

  /**
   * The user may hide this column. The server still sends it. Omitted
   * `hiddenByDefault` starts visible. Visibility is stored in the browser.
   */
  toggleable(options?: { hiddenByDefault?: boolean }): this {
    this.toggleableSpec = { hiddenByDefault: options?.hiddenByDefault === true }
    return this
  }

  private withBooleanFormat(method: string, patch: BooleanColumnFormat): this {
    if (this.spec.kind !== 'boolean') {
      throw new Error(
        `column("${this.key}").${method}() is only available on a boolean column. Call .boolean() first.`
      )
    }
    this.spec = { kind: 'boolean', format: { ...this.spec.format, ...patch } }
    return this
  }
}

export function column(key: string): ColumnDef {
  return new ColumnDef(key)
}
