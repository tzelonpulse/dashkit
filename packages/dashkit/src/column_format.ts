import type { MoneyColumnFormat, NumberColumnFormat } from './columns.ts'

/**
 * Locale used when a number or money column omits `format.locale`.
 * Fixed so `$1,234.50` does not depend on the server or the browser language.
 */
export const DEFAULT_COLUMN_LOCALE = 'en-US'

const formatters = new Map<string, Intl.NumberFormat>()

export function resolveColumnLocale(locale?: string): string {
  return locale ? locale : DEFAULT_COLUMN_LOCALE
}

/**
 * One `Intl.NumberFormat` per locale + options, shared by every cell that
 * uses that column's format. Callers must pass options with a stable key order.
 */
export function columnNumberFormat(
  locale: string | undefined,
  options: Intl.NumberFormatOptions
): Intl.NumberFormat {
  const resolved = resolveColumnLocale(locale)
  const key = `${resolved}\0${JSON.stringify(options)}`
  let formatter = formatters.get(key)
  if (!formatter) {
    formatter = new Intl.NumberFormat(resolved, options)
    formatters.set(key, formatter)
  }
  return formatter
}

export function numberFormatCacheSize(): number {
  return formatters.size
}

/**
 * Finite numbers pass through. Numeric strings (Lucid decimals on pg/mysql,
 * ApiSource JSON) are parsed with `Number`. Anything else, including `''`,
 * is not a number — `Number('')` is 0, which would be a wrong cell.
 */
export function coerceNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed === '') return null
    const numeric = Number(trimmed)
    return Number.isFinite(numeric) ? numeric : null
  }
  return null
}

/**
 * Booleans from JSON, Lucid, and sqlite: `true`/`false`, `1`/`0`, and the
 * strings `"true"`/`"false"`/`"1"`/`"0"`. Anything else is not a boolean.
 */
export function coerceBoolean(value: unknown): boolean | null {
  if (value === true || value === 1 || value === 'true' || value === '1') return true
  if (value === false || value === 0 || value === 'false' || value === '0') return false
  return null
}

/** `'Yes'` / `'No'` for a coerced boolean, or `null` when the value is not one. */
export function booleanCellLabel(value: unknown): 'Yes' | 'No' | null {
  const state = coerceBoolean(value)
  if (state === null) return null
  return state ? 'Yes' : 'No'
}

export function formatNumberValue(value: unknown, format: NumberColumnFormat): string {
  const numeric = coerceNumber(value)
  if (numeric === null) return String(value)
  const options: Intl.NumberFormatOptions = {}
  if (format.decimals !== undefined) {
    options.minimumFractionDigits = format.decimals
    options.maximumFractionDigits = format.decimals
  }
  return columnNumberFormat(format.locale, options).format(numeric)
}

export function formatMoneyValue(value: unknown, format: MoneyColumnFormat): string {
  const numeric = coerceNumber(value)
  if (numeric === null) return String(value)
  return columnNumberFormat(format.locale, {
    style: 'currency',
    currency: format.currency,
  }).format(numeric)
}
