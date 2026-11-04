import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Comment from '#models/comment'
import Post from '#models/post'
import User from '#models/user'

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

test.group('Dashkit table filters', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('filter narrows the table and is echoed back', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Post.createMany([
      { title: 'Draft one', body: null, status: 'draft', publishedAt: null },
      { title: 'Draft two', body: null, status: 'draft', publishedAt: null },
      { title: 'Published one', body: null, status: 'published', publishedAt: null },
    ])

    const response = await client
      .get('/admin/posts')
      .qs({ filter: { status: 'draft' } })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as any
    assert.equal(table.pagination.total, 2)
    assert.deepEqual(table.filters.status, ['draft'])
    assert.equal(table.filters.visibility, 'public')
    const status = table.meta.filters.find((spec: { key: string }) => spec.key === 'status')
    assert.deepEqual(status, {
      key: 'status',
      label: 'Status',
      type: 'select',
      multiple: true,
      options: [
        { value: 'draft', label: 'Draft' },
        { value: 'published', label: 'Published' },
      ],
    })
  })

  test('undefined filter keys are dropped, not forwarded to the source', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    await Post.create({ title: 'One', body: null, status: 'draft', publishedAt: null })

    const response = await client
      .get('/admin/posts')
      .qs({ filter: { status: 'draft', sneaky: 'x' } })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as any
    assert.deepEqual(table.filters.status, ['draft'])
    assert.isUndefined(table.filters.sneaky)
    assert.equal(table.pagination.total, 1)
  })

  test('filters combine with search', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Post.createMany([
      { title: 'Alpha draft', body: null, status: 'draft', publishedAt: null },
      { title: 'Alpha published', body: null, status: 'published', publishedAt: null },
      { title: 'Beta draft', body: null, status: 'draft', publishedAt: null },
    ])

    const response = await client
      .get('/admin/posts')
      .qs({ q: 'alpha', filter: { status: 'draft' } })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as any
    assert.equal(table.pagination.total, 1)
    assert.equal(table.rows[0].values.title, 'Alpha draft')
  })

  test('ternary, multi-select, custom query, and default filters', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Post.createMany([
      {
        title: 'Featured news',
        body: null,
        status: 'published',
        publishedAt: null,
        featured: true,
        visibility: 'public',
        tags: ['news'],
      },
      {
        title: 'Plain tips',
        body: null,
        status: 'draft',
        publishedAt: null,
        featured: false,
        visibility: 'public',
        tags: ['tips'],
      },
      {
        title: 'Private note',
        body: null,
        status: 'draft',
        publishedAt: null,
        featured: false,
        visibility: 'private',
        tags: ['news'],
      },
    ])

    const featured = await client
      .get('/admin/posts')
      .qs({ filter: { featured: 'true' } })
      .withInertia()
      .loginAs(admin)
    const featuredTable = featured.inertiaProps.table as any
    assert.equal(featuredTable.filters.featured, true)
    assert.equal(featuredTable.pagination.total, 1)
    assert.equal(featuredTable.rows[0].values.title, 'Featured news')

    const notFeatured = await client
      .get('/admin/posts')
      .qs({ filter: { featured: 'false' } })
      .withInertia()
      .loginAs(admin)
    const notFeaturedTable = notFeatured.inertiaProps.table as any
    assert.equal(notFeaturedTable.filters.featured, false)
    assert.deepEqual(
      notFeaturedTable.rows.map((row: { values: { title: string } }) => row.values.title).sort(),
      ['Plain tips']
    )

    const ignored = await client
      .get('/admin/posts')
      .qs({ filter: { featured: 'maybe' } })
      .withInertia()
      .loginAs(admin)
    const ignoredTable = ignored.inertiaProps.table as any
    assert.notProperty(ignoredTable.filters, 'featured')
    assert.equal(ignoredTable.filters.visibility, 'public')
    assert.equal(ignoredTable.pagination.total, 2)

    const either = await client
      .get('/admin/posts')
      .qs({ filter: { status: ['draft', 'published'] } })
      .withInertia()
      .loginAs(admin)
    const eitherTable = either.inertiaProps.table as any
    assert.deepEqual(eitherTable.filters.status, ['draft', 'published'])
    assert.equal(eitherTable.pagination.total, 2)

    const tagged = await client
      .get('/admin/posts')
      .qs({ filter: { tag: 'news' } })
      .withInertia()
      .loginAs(admin)
    const taggedTable = tagged.inertiaProps.table as any
    assert.equal(taggedTable.filters.tag, 'news')
    assert.deepEqual(
      taggedTable.rows.map((row: { values: { title: string } }) => row.values.title),
      ['Featured news']
    )

    const firstLoad = await client.get('/admin/posts').withInertia().loginAs(admin)
    const firstTable = firstLoad.inertiaProps.table as any
    assert.equal(firstTable.filters.visibility, 'public')
    const visibility = firstTable.meta.filters.find(
      (spec: { key: string }) => spec.key === 'visibility'
    )
    assert.equal(visibility.default, 'public')
    assert.equal(visibility.multiple, false)
    assert.equal(firstTable.pagination.total, 2)

    const cleared = await client
      .get('/admin/posts')
      .qs({ filter: { visibility: '' } })
      .withInertia()
      .loginAs(admin)
    const clearedTable = cleared.inertiaProps.table as any
    assert.equal(clearedTable.filters.visibility, '')
    assert.equal(clearedTable.pagination.total, 3)
  })

  test('a relation multi-select stays inside the owner scope', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Owner',
      body: null,
      status: 'published',
      publishedAt: null,
    })
    const other = await Post.create({
      title: 'Other',
      body: null,
      status: 'draft',
      publishedAt: null,
    })
    await Comment.createMany([
      { authorName: 'A', body: 'On this post', status: 'pending', postId: post.id },
      { authorName: 'B', body: 'Also here', status: 'approved', postId: post.id },
      { authorName: 'C', body: 'Elsewhere', status: 'spam', postId: other.id },
      { authorName: 'D', body: 'Other pending', status: 'pending', postId: other.id },
    ])

    const response = await client
      .get(`/admin/posts/${post.id}/edit`)
      .qs({ relation: 'comments', rel: { filter: { status: ['pending', 'spam'] } } })
      .withInertia()
      .loginAs(admin)

    const relations = response.inertiaProps.relations as any
    assert.equal(relations.tabs[0].badge, 2)
    assert.deepEqual(relations.table.filters.status, ['pending', 'spam'])
    assert.deepEqual(
      relations.table.rows.map((row: { values: { body: string } }) => row.values.body),
      ['On this post']
    )
  })

  test('products ApiSource receives ternary and multi-select values', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const featured = await client
      .get('/admin/products')
      .qs({ filter: { featured: 'true' } })
      .withInertia()
      .loginAs(admin)
    const featuredTable = featured.inertiaProps.table as any
    assert.equal(featuredTable.filters.featured, true)
    assert.equal(featuredTable.pagination.total, 5)
    assert.isTrue(
      featuredTable.rows.every((row: { values: { featured: boolean } }) => row.values.featured)
    )
    assert.isTrue(
      featuredTable.rows.some((row: { values: { name: string } }) => row.values.name === 'Keyboard')
    )

    const standard = await client
      .get('/admin/products')
      .qs({ filter: { featured: 'false' } })
      .withInertia()
      .loginAs(admin)
    const standardTable = standard.inertiaProps.table as any
    assert.equal(standardTable.filters.featured, false)
    assert.equal(standardTable.pagination.total, 20)
    assert.isFalse(
      standardTable.rows.some((row: { values: { name: string } }) => row.values.name === 'Keyboard')
    )

    const ignored = await client
      .get('/admin/products')
      .qs({ filter: { featured: 'maybe' } })
      .withInertia()
      .loginAs(admin)
    const ignoredTable = ignored.inertiaProps.table as any
    assert.notProperty(ignoredTable.filters, 'featured')
    assert.equal(ignoredTable.pagination.total, 25)

    const categories = await client
      .get('/admin/products')
      .qs({ filter: { category: ['electronics', 'toys'] } })
      .withInertia()
      .loginAs(admin)
    const categoryTable = categories.inertiaProps.table as any
    assert.deepEqual(categoryTable.filters.category, ['electronics', 'toys'])
    assert.equal(categoryTable.pagination.total, 17)
    assert.isFalse(
      categoryTable.rows.some(
        (row: { values: { category: string } }) => row.values.category === 'kitchen'
      )
    )
  })
})
