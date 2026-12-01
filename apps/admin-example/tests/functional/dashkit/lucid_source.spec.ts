import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { LucidSource } from '@tzelonpulse/dashkit'
import Post from '#models/post'

function makeSource() {
  return new LucidSource(Post, { searchable: ['title'] })
}

async function seedPosts(count: number) {
  const posts = Array.from({ length: count }, (_, index) => ({
    title: `Post ${String(index + 1).padStart(2, '0')}`,
    body: null,
    status: index % 2 === 0 ? ('draft' as const) : ('published' as const),
    publishedAt: null,
  }))
  await Post.createMany(posts)
}

test.group('LucidSource', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('list paginates with total across the whole source', async ({ assert }) => {
    await seedPosts(25)

    const page = await makeSource().list({ page: 2, perPage: 10 })

    assert.lengthOf(page.rows, 10)
    assert.equal(page.total, 25)
    assert.equal(page.page, 2)
    assert.equal(page.perPage, 10)
  })

  test('list applies search over configured searchable columns', async ({ assert }) => {
    await seedPosts(12)

    const page = await makeSource().list({ page: 1, perPage: 10, search: 'post 1' })

    // contains-match on the padded titles: Post 10, Post 11, Post 12
    assert.equal(page.total, 3)
  })

  test('list applies filters and sort', async ({ assert }) => {
    await seedPosts(10)

    const page = await makeSource().list({
      page: 1,
      perPage: 10,
      filters: { status: 'published' },
      sort: { key: 'title', dir: 'desc' },
    })

    assert.equal(page.total, 5)
    assert.equal(page.rows[0].title, 'Post 10')
  })

  test('find returns null for a missing id', async ({ assert }) => {
    assert.isNull(await makeSource().find(9999))
  })

  test('create, update and delete round-trip', async ({ assert }) => {
    const source = makeSource()

    const created = await source.create({ title: 'Fresh', status: 'draft' })
    assert.exists(created.id)

    const updated = await source.update(created.id, { title: 'Renamed' })
    assert.equal(updated.title, 'Renamed')

    await source.delete(created.id)
    assert.isNull(await source.find(created.id))
  })
})
