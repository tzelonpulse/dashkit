import { createServer } from 'node:http'
import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import testUtils from '@adonisjs/core/services/test_utils'
import { ApiSource, column, defineResource } from '@tzelonpulse/dashkit'
import dashkit from '@tzelonpulse/dashkit/services/main'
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

test.group('Dashkit table empty states', (group) => {
  group.setup(async () => {
    await testUtils.db().migrate()

    const server = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ items: [], total: 0 }))
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as { port: number }

    dashkit.register([
      defineResource({
        name: 'widgets',
        nav: { hidden: true },
        source: new ApiSource(`http://127.0.0.1:${port}/widgets`),
        transformer: () => ({ name: 'unused' }),
        validator: vine.object({}),
        form: () => [],
        table: () => [column('name')],
      }),
    ])

    return () => {
      server.close()
    }
  })

  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('AC1: an empty posts index with the default visibility cleared returns the configured empty state', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const response = await client
      .get('/admin/posts')
      .qs({ filter: { visibility: '' } })
      .withInertia()
      .loginAs(admin)

    response.assertStatus(200)
    const table = response.inertiaProps.table as any
    assert.equal(table.pagination.total, 0)
    assert.deepEqual(table.rows, [])
    assert.isTrue(table.meta.abilities.create)
    assert.deepEqual(table.meta.emptyState, {
      variant: 'empty',
      heading: 'No posts yet',
      description: 'Write your first post to get started.',
      icon: 'file-text',
    })
  })

  test('AC2: a view-page relation table is empty and cannot create', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Lonely',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })

    const response = await client.get(`/admin/posts/${post.id}`).withInertia().loginAs(admin)
    const table = (response.inertiaProps.relations as any).table
    assert.equal(table.pagination.total, 0)
    assert.isFalse(table.meta.abilities.create)
    assert.equal(table.meta.emptyState.variant, 'empty')
    assert.equal(table.meta.emptyState.heading, 'No comments yet')
  })

  test('AC3: search with the removable visibility default flags the filtered variant', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const response = await client
      .get('/admin/posts')
      .qs({ q: 'nomatch' })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as any
    assert.equal(table.pagination.total, 0)
    assert.isTrue(table.filterIndicators.some((chip: { removable: boolean }) => chip.removable))
    assert.deepEqual(table.meta.emptyState, {
      variant: 'filtered',
      heading: 'No posts match your filters',
    })
  })

  test('AC3: search alone, with the visibility default cleared, says match your search', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const response = await client
      .get('/admin/posts')
      .qs({ q: 'nomatch', filter: { visibility: '' } })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as any
    assert.equal(table.pagination.total, 0)
    assert.isFalse(table.filterIndicators.some((chip: { removable: boolean }) => chip.removable))
    assert.deepEqual(table.meta.emptyState, {
      variant: 'filtered',
      heading: 'No posts match your search',
    })
  })

  test('AC4: an ApiSource resource with upstream total 0 uses the resource name', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const response = await client.get('/admin/widgets').withInertia().loginAs(admin)
    response.assertStatus(200)
    const table = response.inertiaProps.table as any
    assert.equal(table.pagination.total, 0)
    assert.deepEqual(table.rows, [])
    assert.deepEqual(table.meta.emptyState, { variant: 'empty', heading: 'No widgets' })
  })

  test('a non-removable chip does not make an empty posts table filtered', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const response = await client
      .get('/admin/posts')
      .qs({ filter: { visibility: '' } })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as any
    assert.isAbove(table.filterIndicators.length, 0)
    assert.isFalse(table.filterIndicators.some((chip: { removable: boolean }) => chip.removable))
    assert.equal(table.meta.emptyState.variant, 'empty')
  })

  test('an empty posts index counts the removable visibility default as filtered', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const response = await client.get('/admin/posts').withInertia().loginAs(admin)
    const table = response.inertiaProps.table as any
    assert.equal(table.pagination.total, 0)
    assert.deepEqual(
      table.filterIndicators.find((chip: { filter: string }) => chip.filter === 'visibility'),
      { filter: 'visibility', label: 'Visibility: Public', removable: true }
    )
    assert.equal(table.meta.emptyState.variant, 'filtered')
    assert.notProperty(table.meta.emptyState, 'description')
  })

  test('a posts page past the last row omits emptyState while total stays above zero', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    await Post.create({
      title: 'Only one',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })

    const response = await client
      .get('/admin/posts')
      .qs({ page: 9 })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as any
    assert.deepEqual(table.rows, [])
    assert.equal(table.pagination.total, 1)
    assert.notProperty(table.meta, 'emptyState')
  })

  test('a posts index with rows omits emptyState', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Post.create({
      title: 'Visible',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })

    const response = await client.get('/admin/posts').withInertia().loginAs(admin)
    const table = response.inertiaProps.table as any
    assert.equal(table.pagination.total, 1)
    assert.notProperty(table.meta, 'emptyState')
  })

  test('an embedded comments table uses the child empty state', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Owner',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })

    const response = await client
      .get(`/admin/posts/${post.id}/edit`)
      .withInertia()
      .loginAs(admin)
    const table = (response.inertiaProps.relations as any).table
    assert.equal(table.pagination.total, 0)
    assert.isTrue(table.meta.abilities.create)
    assert.equal(table.meta.urls.create, `/admin/posts/${post.id}/relations/comments/create`)
    assert.deepEqual(table.meta.emptyState, {
      variant: 'empty',
      heading: 'No comments yet',
      description: 'Be the first to comment.',
      icon: 'message-square',
    })
  })

  test('ApiSource products search with upstream total 0 is the filtered variant', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const response = await client
      .get('/admin/products')
      .qs({ q: '__no_such_product__' })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as any
    assert.equal(table.pagination.total, 0)
    assert.deepEqual(table.rows, [])
    assert.deepEqual(table.meta.emptyState, {
      variant: 'filtered',
      heading: 'No products match your search',
    })
  })

  test('ApiSource products page past the end omits emptyState', async ({ client, assert }) => {
    const admin = await createAdmin()

    const response = await client
      .get('/admin/products')
      .qs({ page: 9 })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as any
    assert.deepEqual(table.rows, [])
    assert.isAbove(table.pagination.total, 0)
    assert.notProperty(table.meta, 'emptyState')
  })

  test('a filtered comments relation says match your search', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Owner',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })
    await Comment.create({
      authorName: 'Ada',
      body: 'Already here',
      status: 'pending',
      postId: post.id,
    })

    const response = await client
      .get(`/admin/posts/${post.id}/edit`)
      .qs({ relation: 'comments', rel: { q: 'nomatch' } })
      .withInertia()
      .loginAs(admin)

    const table = (response.inertiaProps.relations as any).table
    assert.equal(table.pagination.total, 0)
    assert.deepEqual(table.meta.emptyState, {
      variant: 'filtered',
      heading: 'No comments match your search',
    })
  })
})
