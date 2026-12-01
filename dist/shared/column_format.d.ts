export interface NumberColumnFormat {
    decimals?: number;
    locale?: string;
}
export interface MoneyColumnFormat {
    currency: string;
    locale?: string;
}
/**
 * Locale used when a number or money column omits `format.locale`.
 * Fixed so `$1,234.50` does not depend on the server or the browser language.
 */
export declare const DEFAULT_COLUMN_LOCALE = "en-US";
export declare function resolveColumnLocale(locale?: string): string;
/**
 * One `Intl.NumberFormat` per locale + options, shared by every cell that
 * uses that column's format. Callers must pass options with a stable key order.
 */
export declare function columnNumberFormat(locale: string | undefined, options: Intl.NumberFormatOptions): Intl.NumberFormat;
export declare function numberFormatCacheSize(): number;
/**
 * Finite numbers pass through. Numeric strings (Lucid decimals on pg/mysql,
 * ApiSource JSON) are parsed with `Number`. Anything else, including `''`,
 * is not a number — `Number('')` is 0, which would be a wrong cell.
 */
export declare function coerceNumber(value: unknown): number | null;
/**
 * Booleans from JSON, Lucid, and sqlite: `true`/`false`, `1`/`0`, and the
 * strings `"true"`/`"false"`/`"1"`/`"0"`. Anything else is not a boolean.
 */
export declare function coerceBoolean(value: unknown): boolean | null;
/** `'Yes'` / `'No'` for a coerced boolean, or `null` when the value is not one. */
export declare function booleanCellLabel(value: unknown): 'Yes' | 'No' | null;
export interface BooleanStateLabels {
    trueLabel?: string;
    falseLabel?: string;
    nullLabel?: string;
}
export interface BooleanStateColors {
    true?: string;
    false?: string;
    null?: string;
}
/**
 * `null` and `undefined` are their own state. They are not false.
 * Anything else that does not coerce is left for the caller to show raw.
 */
export declare function readBooleanState(value: unknown): {
    kind: 'state';
    state: true | false | null;
} | {
    kind: 'raw';
};
export declare function booleanStateLabel(state: true | false | null, labels?: BooleanStateLabels): string;
export declare function numberFormatOptions(format: NumberColumnFormat): Intl.NumberFormatOptions;
export declare function moneyFormatOptions(format: MoneyColumnFormat): Intl.NumberFormatOptions;
/**
 * Build (and cache) the column's formatter. Called from `.number()` and
 * `.money()` so a bad currency, locale, or `decimals` fails when the column
 * is defined, not when a cell renders. The thrown error names the column and
 * the bad option; the original RangeError is `cause`.
 */
export declare function defineColumnFormatter(columnKey: string, method: 'number' | 'money', locale: string | undefined, options: Intl.NumberFormatOptions): void;
export declare function formatNumberValue(value: unknown, format: NumberColumnFormat): string;
/**
 * Sum and average use the column formatter, so money keeps its currency.
 * Count is a plain integer, even on a money column. Null is an em dash.
 * `kind` narrows the column the same way `TableColumn` does: money and
 * number keep their format types, and the other kinds do not.
 */
export declare function formatSummaryValue(kind: 'sum' | 'avg' | 'count', value: number | null, column: {
    kind: 'money';
    format: MoneyColumnFormat;
} | {
    kind: 'number';
    format: NumberColumnFormat;
} | {
    kind: 'text' | 'datetime' | 'boolean' | 'badge' | 'icon' | 'image' | 'custom';
    format?: BooleanStateLabels & {
        locale?: string;
        colors?: object;
        map?: object;
        size?: number;
        rounded?: boolean;
    };
}): string;
export declare function formatMoneyValue(value: unknown, format: MoneyColumnFormat): string;
