import { test } from '@japa/runner'
import {
  booleanCellLabel,
  coerceBoolean,
  coerceNumber,
  columnNumberFormat,
  DEFAULT_COLUMN_LOCALE,
  formatMoneyValue,
  formatNumberValue,
  formatSummaryValue,
  numberFormatCacheSize,
  resolveColumnLocale,
} from '../src/shared/column_format.ts'

test.group('cell value coercion', () => {
  test('number and money accept numbers and numeric strings, and keep the default locale', ({
    assert,
  }) => {
    assert.equal(DEFAULT_COLUMN_LOCALE, 'en-US')
    assert.equal(resolveColumnLocale(undefined), 'en-US')
    assert.equal(resolveColumnLocale('de-DE'), 'de-DE')

    assert.equal(formatMoneyValue(1234.5, { currency: 'USD' }), '$1,234.50')
    assert.equal(formatMoneyValue('1234.50', { currency: 'USD' }), '$1,234.50')
    assert.equal(formatMoneyValue('1234.5', { currency: 'USD' }), '$1,234.50')
    assert.equal(formatMoneyValue(' 99 ', { currency: 'USD' }), '$99.00')
    assert.equal(formatMoneyValue('nope', { currency: 'USD' }), 'nope')
    assert.equal(formatMoneyValue('', { currency: 'USD' }), '')
    assert.isNull(coerceNumber(''))
    assert.isNull(coerceNumber('nope'))

    assert.equal(formatNumberValue(1234, { decimals: 0 }), '1,234')
    assert.equal(formatNumberValue('1234', { decimals: 0 }), '1,234')
    assert.equal(formatNumberValue('1234.4', { decimals: 0 }), '1,234')
    assert.equal(formatNumberValue('12.5', { decimals: 1, locale: 'de-DE' }), '12,5')
    assert.equal(formatNumberValue('n/a', {}), 'n/a')

    const formatter = columnNumberFormat(undefined, { style: 'currency', currency: 'USD' })
    assert.equal(formatter.resolvedOptions().locale, 'en-US')
    assert.strictEqual(
      formatter,
      columnNumberFormat(undefined, { style: 'currency', currency: 'USD' })
    )
  })

  test('one Intl.NumberFormat is built per column format, not per value', ({ assert }) => {
    const before = numberFormatCacheSize()
    formatMoneyValue(1, { currency: 'EUR' })
    formatMoneyValue('2.5', { currency: 'EUR' })
    formatMoneyValue(3, { currency: 'EUR' })
    assert.equal(numberFormatCacheSize(), before + 1)

    formatMoneyValue(1, { currency: 'EUR', locale: 'de-DE' })
    assert.equal(numberFormatCacheSize(), before + 2)
  })

  test('a summary uses the column formatter, count stays an integer, and null is an em dash', ({
    assert,
  }) => {
    const money = { kind: 'money' as const, format: { currency: 'USD' } }
    const stock = { kind: 'number' as const, format: { decimals: 0 } }

    assert.equal(formatSummaryValue('sum', 1234.5, money), '$1,234.50')
    assert.equal(formatSummaryValue('avg', 15, money), '$15.00')
    assert.equal(formatSummaryValue('count', 1234, money), '1,234')
    assert.equal(formatSummaryValue('sum', 1234, stock), '1,234')
    assert.equal(formatSummaryValue('sum', null, money), '—')
    assert.equal(formatSummaryValue('avg', null, stock), '—')
    assert.equal(formatSummaryValue('count', 0, money), '0')
  })

  test('booleans accept true/false, 1/0, and their strings', ({ assert }) => {
    assert.equal(booleanCellLabel(true), 'Yes')
    assert.equal(booleanCellLabel(false), 'No')
    assert.equal(booleanCellLabel(1), 'Yes')
    assert.equal(booleanCellLabel(0), 'No')
    assert.equal(booleanCellLabel('true'), 'Yes')
    assert.equal(booleanCellLabel('false'), 'No')
    assert.equal(booleanCellLabel('1'), 'Yes')
    assert.equal(booleanCellLabel('0'), 'No')
    assert.isNull(booleanCellLabel('yes'))
    assert.isNull(booleanCellLabel(null))
    assert.isNull(coerceBoolean(2))
    assert.isNull(booleanCellLabel(''))
  })
})
