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

test.group('Dashkit CRUD surface', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('index renders dashkit/index with the TableSchema', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Post.createMany([
      { title: 'Alpha', body: null, status: 'draft', publishedAt: null },
      { title: 'Beta', body: null, status: 'published', publishedAt: null },
    ])

    const response = await client.get('/admin/posts').withInertia().loginAs(admin)

    response.assertStatus(200)
    response.assertInertiaComponent('dashkit/index')

    const table = response.inertiaProps.table as any
    assert.equal(table.resource, 'posts')
    assert.deepEqual(
      table.columns.map((col: any) => col.key),
      [
        'title',
        'status',
        'featured',
        'visibility',
        'coverImage',
        'price',
        'publishedAt',
        'internalRef',
      ]
    )
    assert.lengthOf(table.rows, 2)
    assert.equal(table.pagination.total, 2)
    assert.deepEqual(table.meta.urls, {
      index: '/admin/posts',
      create: '/admin/posts/create',
    })
  })

  test('index applies sort, search and pagination from the query string', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    await Post.createMany(
      Array.from({ length: 20 }, (_, index) => ({
        title: `Post ${String(index + 1).padStart(2, '0')}`,
        body: null,
        status: 'draft' as const,
        publishedAt: null,
      }))
    )

    const response = await client
      .get('/admin/posts')
      .qs({ sort: 'title', dir: 'desc', page: 2, perPage: 5 })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as any
    assert.deepEqual(table.sort, { key: 'title', dir: 'desc' })
    assert.equal(table.pagination.page, 2)
    assert.equal(table.pagination.lastPage, 4)
    // page 2 of desc-sorted 20: Post 15..11
    assert.equal(table.rows[0].values.title, 'Post 15')

    const searched = await client
      .get('/admin/posts')
      .qs({ q: 'post 0' })
      .withInertia()
      .loginAs(admin)

    assert.equal((searched.inertiaProps.table as any).pagination.total, 9)
  })

  test('index rejects sorting by a non-sortable column', async ({ client, assert }) => {
    const admin = await createAdmin()

    const response = await client
      .get('/admin/posts')
      .qs({ sort: 'status', dir: 'asc' })
      .withInertia()
      .loginAs(admin)

    assert.isNull((response.inertiaProps.table as any).sort)
  })

  test('create renders an empty form, store persists and redirects to edit', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const createPage = await client.get('/admin/posts/create').withInertia().loginAs(admin)
    createPage.assertInertiaComponent('dashkit/form')
    const schema = createPage.inertiaProps.schema as any
    assert.equal(schema.operation, 'create')
    assert.isNull(schema.record)
    assert.deepEqual(schema.meta.submit, { method: 'post', url: '/admin/posts' })

    const store = await client
      .post('/admin/posts')
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({ title: 'Brand new', body: null, status: 'draft', publishedAt: null })

    store.assertStatus(200)
    assert.equal((store.inertiaProps as any).flash.success, 'Post created')
    const created = await Post.findByOrFail('title', 'Brand new')
    assert.equal(created.status, 'draft')
  })

  test('show renders the view operation', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Viewable',
      body: null,
      status: 'draft',
      publishedAt: null,
    })

    const response = await client.get(`/admin/posts/${post.id}`).withInertia().loginAs(admin)

    response.assertInertiaComponent('dashkit/form')
    const schema = response.inertiaProps.schema as any
    assert.equal(schema.operation, 'view')
    assert.deepEqual(schema.record, { id: post.id })
  })

  test('destroy deletes the record and redirects to the index', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Doomed',
      body: null,
      status: 'draft',
      publishedAt: null,
    })

    const response = await client
      .delete(`/admin/posts/${post.id}`)
      .withCsrfToken()
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/admin/posts')
    assert.isNull(await Post.find(post.id))
  })
})
