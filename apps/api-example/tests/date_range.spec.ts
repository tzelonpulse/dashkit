import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { applyPrice } from '../app/controllers/products_controller.ts'
import { dateRangeBounds } from '../app/date_range.ts'

void describe('products date range', () => {
  void it('uses a half-open day in Asia/Jerusalem', () => {
    const bounds = dateRangeBounds(
      { from: '2026-01-15', until: '2026-01-15' },
      { time: false, zone: 'Asia/Jerusalem' }
    )
    assert.deepEqual(bounds, {
      from: { operator: '>=', value: '2026-01-15 00:00:00' },
      until: { operator: '<', value: '2026-01-16 00:00:00' },
    })
  })

  void it('ignores a garbage date', () => {
    const bounds = dateRangeBounds(
      { from: 'garbage', until: '2026-01-15' },
      { time: false, zone: 'Asia/Jerusalem' }
    )
    assert.equal(bounds.from, undefined)
    assert.deepEqual(bounds.until, { operator: '<', value: '2026-01-16 00:00:00' })
  })

  void it('ignores a non-numeric price', () => {
    const calls: Array<[string, string, number]> = []
    const query = {
      where(column: string, operator: string, value: number) {
        calls.push([column, operator, value])
      },
    }
    applyPrice(query as never, { min: 'abc', max: '12' })
    assert.deepEqual(calls, [['price', '<=', 12]])
  })

  void it('keeps an inverted range and does not swap the bounds', () => {
    const bounds = dateRangeBounds(
      { from: '2026-10-15', until: '2026-10-01' },
      { time: false, zone: 'UTC' }
    )
    assert.equal(bounds.from?.value, '2026-10-15 00:00:00')
    assert.equal(bounds.until?.value, '2026-10-02 00:00:00')
  })
})
