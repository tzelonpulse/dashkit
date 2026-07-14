import { test } from '@japa/runner'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { normalizeTransformer } from '../src/index.ts'

interface PostRow {
  id: number
  title: string
  secret: string
}

class PostTransformer extends BaseTransformer<PostRow> {
  toObject() {
    return this.pick(this.resource, ['id', 'title'])
  }
}

test.group('normalizeTransformer', () => {
  test('accepts a plain serialize function', ({ assert }) => {
    const serialize = normalizeTransformer<PostRow>((record) => ({
      id: record.id,
      title: record.title.toUpperCase(),
    }))

    assert.deepEqual(serialize({ id: 1, title: 'hello', secret: 'x' }), {
      id: 1,
      title: 'HELLO',
    })
  })

  test('adapts an official BaseTransformer subclass via toObject()', ({ assert }) => {
    const serialize = normalizeTransformer<PostRow>(PostTransformer)

    assert.deepEqual(serialize({ id: 42, title: 'hello', secret: 'x' }), {
      id: 42,
      title: 'hello',
    })
  })
})
