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

/**
 * Chainable definition for one table column — pure data, like FieldDef.
 * Kind setters are exclusive: the last one wins and replaces `format`.
 */
export class ColumnDef {
  labelText?: string
  isSortable = false
  kind: ColumnKind = 'text'
  format?: ColumnFormat

  constructor(readonly key: string) {}

  label(label: string): this {
    this.labelText = label
    return this
  }

  sortable(): this {
    this.isSortable = true
    return this
  }

  badge(options?: { colors?: Record<string, ColumnColor> }): this {
    this.kind = 'badge'
    this.format = options?.colors ? { colors: options.colors } : undefined
    return this
  }

  boolean(): this {
    this.kind = 'boolean'
    this.format = undefined
    return this
  }

  number(options?: { decimals?: number; locale?: string }): this {
    this.kind = 'number'
    const format: NumberColumnFormat = {}
    if (options?.decimals !== undefined) format.decimals = options.decimals
    if (options?.locale !== undefined) format.locale = options.locale
    this.format = format
    return this
  }

  money(currency: string, options?: { locale?: string }): this {
    if (typeof currency !== 'string' || currency.trim() === '') {
      throw new Error('column().money() requires a currency code, for example "USD".')
    }
    this.kind = 'money'
    const format: MoneyColumnFormat = { currency }
    if (options?.locale !== undefined) format.locale = options.locale
    this.format = format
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
    this.kind = 'icon'
    this.format = {
      map: options.map,
      ...(options.colors ? { colors: options.colors } : {}),
    }
    return this
  }

  /**
   * Thumbnail. `size` defaults to 40 and `rounded` to false. The server
   * resolves stored keys to file URLs in `buildTable`; this only records
   * how the client should draw the image.
   */
  image(options?: { size?: number; rounded?: boolean }): this {
    this.kind = 'image'
    this.format = {
      size: options?.size ?? 40,
      rounded: options?.rounded ?? false,
    }
    return this
  }

  dateTime(): this {
    this.kind = 'datetime'
    this.format = undefined
    return this
  }
}

export function column(key: string): ColumnDef {
  return new ColumnDef(key)
}
