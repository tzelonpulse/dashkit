import { test } from '@japa/runner'
import { useTimeZone } from '#tests/helpers/timezone'

test.group('useTimeZone', (group) => {
  let previous: string | undefined

  group.each.setup(() => {
    previous = process.env.TZ
    return () => {
      if (previous === undefined) delete process.env.TZ
      else process.env.TZ = previous
    }
  })

  test('restores the previous TZ on dispose', ({ assert }) => {
    process.env.TZ = 'UTC'
    {
      using _tz = useTimeZone('Asia/Jerusalem')
      assert.equal(process.env.TZ, 'Asia/Jerusalem')
    }
    assert.equal(process.env.TZ, 'UTC')
  })

  test('deletes TZ when it was unset and never leaves the string undefined', ({ assert }) => {
    delete process.env.TZ
    {
      using _tz = useTimeZone('Asia/Jerusalem')
      assert.equal(process.env.TZ, 'Asia/Jerusalem')
    }
    assert.isUndefined(process.env.TZ)
    assert.notEqual(process.env.TZ, 'undefined')
    assert.isFalse(Object.hasOwn(process.env, 'TZ'))
  })

  test('restores the previous TZ when the block throws', ({ assert }) => {
    process.env.TZ = 'Europe/Berlin'
    assert.throws(() => {
      using _tz = useTimeZone('Asia/Jerusalem')
      assert.equal(process.env.TZ, 'Asia/Jerusalem')
      throw new Error('fail the block')
    }, /fail the block/)
    assert.equal(process.env.TZ, 'Europe/Berlin')
    assert.notEqual(process.env.TZ, 'undefined')
  })

  test('restores TZ after an awaited body', async ({ assert }) => {
    delete process.env.TZ
    {
      using _tz = useTimeZone('Asia/Jerusalem')
      await Promise.resolve()
      assert.equal(process.env.TZ, 'Asia/Jerusalem')
    }
    assert.isUndefined(process.env.TZ)
    assert.notEqual(process.env.TZ, 'undefined')
  })
})
