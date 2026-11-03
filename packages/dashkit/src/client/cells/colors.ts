import type { ColumnColor } from '../../columns.ts'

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

export const columnColorClassName: Record<ColumnColor, string> = {
  gray: 'text-muted-foreground',
  primary: 'text-primary',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-destructive',
  info: 'text-info',
}
