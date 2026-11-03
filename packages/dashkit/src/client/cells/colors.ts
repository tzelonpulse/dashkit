import { COLUMN_COLOR_NAMES, type ColumnColor, type ColumnColorName } from '../../columns.ts'

/**
 * The one map from a column color name to a Badge variant.
 * `gray` uses `secondary` — the variant badge columns render today — and
 * unmapped values use that same variant so existing badges do not change.
 */
export const columnColorBadgeVariant = {
  gray: 'secondary',
  primary: 'default',
  success: 'success',
  warning: 'warning',
  danger: 'destructive',
  info: 'info',
} as const

export const UNMAPPED_BADGE_VARIANT = 'secondary' as const

export function isNamedColumnColor(color: string): color is ColumnColorName {
  return (COLUMN_COLOR_NAMES as readonly string[]).includes(color)
}

/** Dark text on a light hex, white text on a dark hex. */
export function hexBadgeStyle(hex: string): { backgroundColor: string; color: string } {
  return { backgroundColor: hex, color: foregroundForHex(hex) }
}

export function hexTextStyle(hex: string): { color: string } {
  return { color: hex }
}

function foregroundForHex(hex: string): string {
  const normalized = hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex
  const r = Number.parseInt(normalized.slice(1, 3), 16)
  const g = Number.parseInt(normalized.slice(3, 5), 16)
  const b = Number.parseInt(normalized.slice(5, 7), 16)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.6 ? '#1c1917' : '#ffffff'
}

export const columnColorClassName: Record<ColumnColorName, string> = {
  gray: 'text-muted-foreground',
  primary: 'text-primary',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-destructive',
  info: 'text-info',
}
