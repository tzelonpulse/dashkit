import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { assertRowsInclude } from '@tzelonpulse/dashkit/testing'
import Post from '#models/post'
import Comment from '#models/comment'
import User from '#models/user'

test.group('Dashkit table column types', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('Lucid posts index emits every new kind and resolves image URLs', async ({
    client,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const priced = await Post.create({
      title: 'Priced',
      body: null,
      status: 'published',
      publishedAt: null,
      featured: true,
      visibility: 'public',
      coverImage: 'posts/pixel.png',
      price: '1234.50',
    })
    await Post.create({
      title: 'Remote cover',
      body: null,
      status: 'draft',
      publishedAt: null,
      featured: false,
      visibility: 'private',
      coverImage: 'https://cdn.example.com/cover.png',
      price: null,
    })

    const response = await client
      .get('/admin/posts')
      .qs({ filter: { visibility: '' } })
      .withInertia()
      .loginAs(admin)
    response.assertStatus(200)
    const table = response.inertiaProps.table as {
      columns: Array<Record<string, unknown>>
      rows: Array<{ id: number; values: Record<string, unknown> }>
    }
    const byKey = Object.fromEntries(table.columns.map((column) => [column.key, column]))

    assert.equal(byKey.title.kind, 'text')
    assert.notProperty(byKey.title, 'format')
    assert.deepEqual(byKey.status.format, { colors: { draft: 'gray', published: '#16a34a' } })
    assert.equal(byKey.featured.kind, 'boolean')
    assert.notProperty(byKey.featured, 'format')
    assert.equal(byKey.visibility.kind, 'icon')
    assert.deepEqual((byKey.visibility.format as { map: unknown }).map, {
      public: 'globe',
      members: 'users',
      private: 'lock',
    })
    assert.equal(byKey.coverImage.kind, 'image')
    assert.deepEqual(byKey.coverImage.format, { size: 40, rounded: true })
    assert.equal(byKey.price.kind, 'money')
    assert.deepEqual(byKey.price.format, { currency: 'USD' })
    assert.equal(byKey.publishedAt.kind, 'datetime')
    assert.notProperty(byKey.publishedAt, 'format')

    const row = table.rows.find((candidate) => candidate.id === priced.id)!
    // Raw values: the client formats money and booleans. Image keys are URLs.
    assert.equal(row.values.price, '1234.50')
    assert.equal(row.values.featured, true)
    assert.equal(row.values.coverImage, '/admin/files/posts/pixel.png')
    assert.equal(row.values.title, 'Priced')

    const remote = table.rows.find((candidate) => candidate.values.title === 'Remote cover')!
    assert.equal(remote.values.coverImage, 'https://cdn.example.com/cover.png')
    assert.equal(remote.values.price, null)
    assert.equal(remote.values.featured, false)
  })

  test('ApiSource products index emits money and number without formatting the raw value', async ({
    client,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })

    const response = await client.get('/admin/products').withInertia().loginAs(admin)
    response.assertStatus(200)
    // The stub sends the decimal as a string, the same shape as pg/mysql.
    // Formatting to $1,234.50 happens in the cell renderer, not in ApiSource.
    assertRowsInclude(response.inertiaProps.table, [
      { name: 'Keyboard', price: '1234.50', stock: 1234 },
    ])
    const table = response.inertiaProps.table as { columns: Array<Record<string, unknown>> }
    const byKey = Object.fromEntries(table.columns.map((column) => [column.key, column]))

    assert.equal(byKey.name.kind, 'text')
    assert.notProperty(byKey.name, 'format')
    assert.equal(byKey.category.kind, 'badge')
    assert.notProperty(byKey.category, 'format')
    assert.equal(byKey.price.kind, 'money')
    assert.deepEqual(byKey.price.format, { currency: 'USD' })
    assert.equal(byKey.stock.kind, 'number')
    assert.deepEqual(byKey.stock.format, { decimals: 0 })
    assert.equal(byKey.createdAt.kind, 'datetime')
    assert.notProperty(byKey.createdAt, 'format')
  })

  test('an existing badge column still has no format', async ({ client, assert }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const post = await Post.create({
      title: 'Host',
      body: null,
      status: 'draft',
      publishedAt: null,
    })
    await Comment.create({
      authorName: 'A',
      body: 'pending!',
      status: 'pending',
      postId: post.id,
    })

    const response = await client.get('/admin/comments').withInertia().loginAs(admin)
    const table = response.inertiaProps.table as { columns: Array<Record<string, unknown>> }
    const status = table.columns.find((column) => column.key === 'status')
    assert.equal(status?.kind, 'badge')
    assert.notProperty(status ?? {}, 'format')
  })

  test('toggleable columns stay on the schema and in the row', async ({ client, assert }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const post = await Post.create({
      title: 'Priced',
      body: null,
      status: 'published',
      publishedAt: null,
      featured: true,
      visibility: 'public',
      price: '1234.50',
      internalRef: 'crm-27',
    })

    const response = await client.get('/admin/posts').withInertia().loginAs(admin)
    response.assertStatus(200)
    const table = response.inertiaProps.table as {
      columns: Array<Record<string, unknown>>
      rows: Array<{ id: number; values: Record<string, unknown> }>
    }
    const byKey = Object.fromEntries(table.columns.map((column) => [column.key, column]))

    assert.notProperty(byKey.title, 'toggleable')
    assert.deepEqual(byKey.price.toggleable, { hiddenByDefault: false })
    assert.deepEqual(byKey.internalRef.toggleable, { hiddenByDefault: true })
    assert.equal(byKey.price.kind, 'money')

    const row = table.rows.find((candidate) => candidate.id === post.id)!
    assert.equal(row.values.price, '1234.50')
    assert.equal(row.values.internalRef, 'crm-27')
    assert.equal(row.values.title, 'Priced')
  })
})
