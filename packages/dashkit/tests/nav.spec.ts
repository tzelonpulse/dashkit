import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { buildNav, defineResource, type DataSource } from '../src/index.ts'

function makeResource(name: string, nav?: Parameters<typeof defineResource>[0]['nav']) {
  return defineResource({
    name,
    source: {} as DataSource,
    transformer: (record) => record as Record<string, unknown>,
    validator: vine.object({}),
    form: () => [],
    nav,
  })
}

test.group('buildNav', () => {
  test('derives items from resources: labels, urls, groups, sort, badges', async ({ assert }) => {
    const nav = await buildNav(
      [
        makeResource('posts', { group: 'Content', sort: 1 }),
        makeResource('comments', {
          group: 'Content',
          sort: 2,
          badge: async () => 3,
        }),
        makeResource('products', { label: 'Catalog items', group: 'Catalog' }),
        makeResource('secrets', { hidden: true }),
        makeResource('tags'),
      ],
      { prefix: '/admin', brand: 'Dashkit Demo' }
    )

    assert.deepEqual(nav, {
      brand: 'Dashkit Demo',
      items: [
        { label: 'Posts', url: '/admin/posts', group: 'Content' },
        { label: 'Comments', url: '/admin/comments', group: 'Content', badge: 3 },
        { label: 'Catalog items', url: '/admin/products', group: 'Catalog' },
        { label: 'Tags', url: '/admin/tags' },
      ],
    })
  })

  test('sorts by nav.sort then registration order', async ({ assert }) => {
    const nav = await buildNav(
      [
        makeResource('zebras'),
        makeResource('apples', { sort: -1 }),
        makeResource('middles'),
      ],
      { prefix: '/admin', brand: 'X' }
    )

    assert.deepEqual(
      nav.items.map((item) => item.label),
      ['Apples', 'Zebras', 'Middles']
    )
  })
})
