import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { ApiSource, defineResource, relation, type DataSource } from '../src/index.ts'

function emptySource(): DataSource {
  return {
    async list(params) {
      return { rows: [], total: 0, page: params.page, perPage: params.perPage }
    },
    async find() {
      return null
    },
    async create() {
      return {}
    },
    async update() {
      return {}
    },
    async delete() {},
  }
}

const resource = {
  transformer: () => ({}),
  validator: vine.compile(vine.object({})),
  form: () => [],
}

test.group('belongsToMany definition', () => {
  test('a source without manyToMany throws when the relation is declared', ({ assert }) => {
    assert.throws(
      () =>
        defineResource({
          name: 'posts',
          source: emptySource(),
          ...resource,
          relations: () => [
            relation.belongsToMany('tags', { resource: 'tags', recordTitle: 'name' }),
          ],
        }),
      /belongsToMany\("tags"\) requires a source with manyToMany\(\)/
    )
  })

  test('ApiSource throws that many-to-many is HasMany-only', ({ assert }) => {
    assert.throws(
      () =>
        defineResource({
          name: 'products',
          source: new ApiSource('http://example.test/products'),
          ...resource,
          relations: () => [
            relation.belongsToMany('tags', { resource: 'tags', recordTitle: 'name' }),
          ],
        }),
      /ApiSource does not support many-to-many \("tags"\)\. ApiSource is HasMany-only\./
    )
  })
})
