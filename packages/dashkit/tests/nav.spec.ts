import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { buildNav, defineResource, humanize, type DataSource, type NavEntry } from '../src/index.ts'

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

function asEntries(resources: Array<ReturnType<typeof makeResource>>, prefix = '/admin'): NavEntry[] {
  return resources.map((resource, registrationIndex) => ({
    label: resource.nav?.label ?? humanize(resource.name),
    url: `${prefix}/${resource.name}`,
    nav: resource.nav,
    registrationIndex,
  }))
}

test.group('buildNav', () => {
  test('derives items from resources: labels, urls, groups, sort, badges', async ({ assert }) => {
    const nav = await buildNav(
      asEntries([
        makeResource('posts', { group: 'Content', sort: 1 }),
        makeResource('comments', {
          group: 'Content',
          sort: 2,
          badge: async () => 3,
        }),
        makeResource('products', { label: 'Catalog items', group: 'Catalog' }),
        makeResource('secrets', { hidden: true }),
        makeResource('tags'),
      ]),
      { brand: 'Dashkit Demo' }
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
      asEntries([
        makeResource('zebras'),
        makeResource('apples', { sort: -1 }),
        makeResource('middles'),
      ]),
      { brand: 'X' }
    )

    assert.deepEqual(
      nav.items.map((item) => item.label),
      ['Apples', 'Zebras', 'Middles']
    )
  })
})
