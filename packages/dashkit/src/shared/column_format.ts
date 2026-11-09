export interface NumberColumnFormat {
  decimals?: number
  locale?: string
}

export interface MoneyColumnFormat {
  currency: string
  locale?: string
}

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

export interface BooleanStateLabels {
  trueLabel?: string
  falseLabel?: string
  nullLabel?: string
}

export interface BooleanStateColors {
  true?: string
  false?: string
  null?: string
}

/**
 * `null` and `undefined` are their own state. They are not false.
 * Anything else that does not coerce is left for the caller to show raw.
 */
export function readBooleanState(
  value: unknown
): { kind: 'state'; state: true | false | null } | { kind: 'raw' } {
  if (value === null || value === undefined) return { kind: 'state', state: null }
  const coerced = coerceBoolean(value)
  if (coerced === null) return { kind: 'raw' }
  return { kind: 'state', state: coerced }
}

export function booleanStateLabel(
  state: true | false | null,
  labels?: BooleanStateLabels
): string {
  if (state === true) return labels?.trueLabel ?? 'Yes'
  if (state === false) return labels?.falseLabel ?? 'No'
  return labels?.nullLabel ?? 'Unknown'
}

export function numberFormatOptions(format: NumberColumnFormat): Intl.NumberFormatOptions {
  const options: Intl.NumberFormatOptions = {}
  if (format.decimals !== undefined) {
    options.minimumFractionDigits = format.decimals
    options.maximumFractionDigits = format.decimals
  }
  return options
}

export function moneyFormatOptions(format: MoneyColumnFormat): Intl.NumberFormatOptions {
  return { style: 'currency', currency: format.currency }
}

/**
 * Build (and cache) the column's formatter. Called from `.number()` and
 * `.money()` so a bad currency, locale, or `decimals` fails when the column
 * is defined, not when a cell renders. The thrown error names the column and
 * the bad option; the original RangeError is `cause`.
 */
export function defineColumnFormatter(
  columnKey: string,
  method: 'number' | 'money',
  locale: string | undefined,
  options: Intl.NumberFormatOptions
): void {
  try {
    columnNumberFormat(locale, options)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(
      `column("${columnKey}").${method}() ${badFormatOption(locale, options, reason)}`,
      { cause: error }
    )
  }
}

function badFormatOption(
  locale: string | undefined,
  options: Intl.NumberFormatOptions,
  reason: string
): string {
  if (/currency code/i.test(reason)) {
    return `has an invalid currency "${String(options.currency)}". Use an ISO 4217 code such as "USD". (${reason})`
  }
  if (/FractionDigits/i.test(reason)) {
    return `has invalid decimals ${String(options.minimumFractionDigits)}. Use a value Intl accepts (0 or greater). (${reason})`
  }
  if (/locale|language tag/i.test(reason)) {
    return `has an invalid locale "${locale ?? ''}". Use a BCP 47 tag such as "en-US". (${reason})`
  }
  return `failed: ${reason}`
}

export function formatNumberValue(value: unknown, format: NumberColumnFormat): string {
  const numeric = coerceNumber(value)
  if (numeric === null) return String(value)
  return columnNumberFormat(format.locale, numberFormatOptions(format)).format(numeric)
}

/**
 * Sum and average use the column formatter, so money keeps its currency.
 * Count is a plain integer, even on a money column. Null is an em dash.
 * `kind` narrows the column the same way `TableColumn` does: money and
 * number keep their format types, and the other kinds do not.
 */
export function formatSummaryValue(
  kind: 'sum' | 'avg' | 'count',
  value: number | null,
  column:
    | { kind: 'money'; format: MoneyColumnFormat }
    | { kind: 'number'; format: NumberColumnFormat }
    | {
        kind: 'text' | 'datetime' | 'boolean' | 'badge' | 'icon' | 'image' | 'custom'
        format?: BooleanStateLabels & {
          locale?: string
          colors?: object
          map?: object
          size?: number
          rounded?: boolean
        }
      }
): string {
  if (value === null) return '—'
  if (kind === 'count') return formatNumberValue(value, { decimals: 0, locale: summaryLocale(column) })
  if (column.kind === 'money') return formatMoneyValue(value, column.format)
  if (column.kind === 'number') return formatNumberValue(value, column.format)
  return formatNumberValue(value, {})
}

function summaryLocale(
  column: Parameters<typeof formatSummaryValue>[2]
): string | undefined {
  if (column.kind === 'money' || column.kind === 'number') return column.format.locale
  return column.format?.locale
}

export function formatMoneyValue(value: unknown, format: MoneyColumnFormat): string {
  const numeric = coerceNumber(value)
  if (numeric === null) return String(value)
  return columnNumberFormat(format.locale, moneyFormatOptions(format)).format(numeric)
}
