import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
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
    assert.deepEqual(table.filters, { status: 'draft' })
    assert.deepEqual(table.meta.filters, [
      {
        key: 'status',
        label: 'Status',
        type: 'select',
        options: [
          { value: 'draft', label: 'Draft' },
          { value: 'published', label: 'Published' },
        ],
      },
    ])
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
    assert.deepEqual(table.filters, { status: 'draft' })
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
})
