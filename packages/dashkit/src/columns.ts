import { defineColumnFormatter, moneyFormatOptions, numberFormatOptions } from './column_format.ts'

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
 * Closed color names for badge and icon columns. These are not Badge
 * variant names: `gray` renders with the current secondary badge, and an
 * unmapped value does too, so existing badges stay put.
 */
export type ColumnColor = 'gray' | 'primary' | 'success' | 'warning' | 'danger' | 'info'

/**
 * Lucide icons a resource may name. The client map in
 * `client/cells/icons.ts` must list exactly these keys (named imports only,
 * so the bundle stays tree-shaken).
 */
export const ICON_NAMES = [
  'ban',
  'bell',
  'check',
  'circle-alert',
  'circle-check',
  'circle-x',
  'clock',
  'eye',
  'eye-off',
  'file',
  'file-text',
  'globe',
  'heart',
  'house',
  'image',
  'lock',
  'mail',
  'pencil',
  'search',
  'settings',
  'shield',
  'star',
  'tag',
  'trash-2',
  'users',
  'x',
] as const

export type IconName = (typeof ICON_NAMES)[number]

const ICON_NAME_LIST: readonly string[] = ICON_NAMES

function isIconName(name: string): name is IconName {
  return ICON_NAME_LIST.includes(name)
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
      if (!isIconName(name)) {
        throw new Error(
          `Unknown icon "${String(name)}" for value "${value}". Icons must be on the allow-list: ${ICON_NAMES.join(', ')}.`
        )
      }
    }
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
