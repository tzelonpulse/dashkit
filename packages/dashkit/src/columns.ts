// The `.js` suffix is required. lucide-react ships `dynamic.js` but no `exports`
// map, and NodeNext will not resolve the bare `lucide-react/dynamic` subpath.
// `iconNames` is the name list only. The icon components stay behind dynamic
// import() and are not loaded when this module evaluates.
import { iconNames } from 'lucide-react/dynamic.js'
import type { IconName } from 'lucide-react/dynamic.js'
import { defineColumnFormatter, moneyFormatOptions, numberFormatOptions } from './column_format.ts'

export type { IconName }

const LUCIDE_ICON_NAMES: ReadonlySet<string> = new Set(iconNames)

export type ColumnKind =
  | 'text'
  | 'badge'
  | 'datetime'
  | 'boolean'
  | 'number'
  | 'money'
  | 'icon'
  | 'image'

/**
 * Named colors for badge and icon columns. These are not Badge variant
 * names: `gray` renders with the current secondary badge, and an unmapped
 * value does too, so existing badges stay put. A `#rgb` or `#rrggbb` hex
 * is also allowed and painted as-is.
 */
export const COLUMN_COLOR_NAMES = ['gray', 'primary', 'success', 'warning', 'danger', 'info'] as const

export type ColumnColorName = (typeof COLUMN_COLOR_NAMES)[number]

export type ColumnColor = ColumnColorName | `#${string}`

const COLUMN_COLOR_NAME_SET: ReadonlySet<string> = new Set(COLUMN_COLOR_NAMES)
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

function assertColumnColors(
  columnKey: string,
  method: 'badge' | 'icon',
  colors: Record<string, ColumnColor> | undefined
): void {
  if (!colors) return
  for (const [value, color] of Object.entries(colors)) {
    if (COLUMN_COLOR_NAME_SET.has(color) || HEX_COLOR.test(color)) continue
    throw new Error(
      `column("${columnKey}").${method}() has an invalid color "${color}" for value "${value}". Use gray, primary, success, warning, danger, info, or a hex color such as "#7c3aed".`
    )
  }
}

export interface BadgeColumnFormat {
  colors?: Record<string, ColumnColor>
}

export interface NumberColumnFormat {
  decimals?: number
  locale?: string
}

export interface MoneyColumnFormat {
  currency: string
  locale?: string
}

export interface IconColumnFormat {
  map: Record<string, IconName>
  colors?: Record<string, ColumnColor>
}

export interface ImageColumnFormat {
  size: number
  rounded: boolean
}

export type ColumnFormat =
  | BadgeColumnFormat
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
  | { kind: 'boolean' }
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
  spec: ColumnSpec = { kind: 'text' }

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

  sortable(): this {
    this.isSortable = true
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
      if (!LUCIDE_ICON_NAMES.has(name)) {
        throw new Error(
          `column("${this.key}").icon() has an unknown icon "${String(name)}" for value "${value}". Use a Lucide icon name such as "globe".`
        )
      }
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
}

export function column(key: string): ColumnDef {
  return new ColumnDef(key)
}
