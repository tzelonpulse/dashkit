import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { deriveHints } from '../src/index.ts'

test.group('deriveHints', () => {
  test('derives required and maxLength from a compiled validator', ({ assert }) => {
    const validator = vine.compile(
      vine.object({
        title: vine.string().maxLength(255),
        body: vine.string().optional(),
        status: vine.enum(['draft', 'published']),
        publishedAt: vine.date().nullable(),
      })
    )

    assert.deepEqual(deriveHints(validator), {
      title: { required: true, maxLength: 255 },
      status: { required: true },
    })
  })
})
