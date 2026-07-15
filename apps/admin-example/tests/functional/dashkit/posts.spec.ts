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

async function createDraftPost() {
  return Post.create({
    title: 'Hello',
    body: 'World',
    status: 'draft',
    publishedAt: null,
  })
}

test.group('Dashkit posts resource', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('edit renders dashkit/form with the FormSchema', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await createDraftPost()

    const response = await client
      .get(`/admin/posts/${post.id}/edit`)
      .withInertia()
      .loginAs(admin)

    response.assertStatus(200)
    response.assertInertiaComponent('dashkit/form')

    const schema = response.inertiaProps.schema as any
    assert.equal(schema.resource, 'posts')
    assert.equal(schema.operation, 'edit')
    assert.deepEqual(schema.record, { id: post.id })
    assert.deepEqual(schema.meta.submit, { method: 'put', url: `/admin/posts/${post.id}` })
    assert.deepEqual(schema.meta.reloadOn, ['status'])

    const section = schema.layout[0]
    assert.equal(section.type, 'section')
    const byKey = Object.fromEntries(section.children.map((child: any) => [child.key, child]))

    assert.equal(byKey.title.value, 'Hello')
    assert.deepEqual(byKey.title.validation, { required: true, maxLength: 255 })
    assert.equal(byKey.status.value, 'draft')
    // draft post → server-computed visibility hides the publish date
    assert.equal(byKey.publishedAt.visible, false)
  })

  test('reactive reload: current input in the query string recomputes visibility', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await createDraftPost()

    // simulates router.reload({ only: ['schema'], data: values }) — a GET
    // partial reload carrying the client's current form state as query params
    const response = await client
      .get(`/admin/posts/${post.id}/edit`)
      .qs({ title: 'Hello', body: 'World', status: 'published', publishedAt: '' })
      .withInertia()
      .loginAs(admin)

    response.assertStatus(200)

    const schema = response.inertiaProps.schema as any
    const byKey = Object.fromEntries(
      schema.layout[0].children.map((child: any) => [child.key, child])
    )

    // the record still says draft, but the in-flight input says published
    assert.equal(byKey.publishedAt.visible, true)
    // input overrides record in the value scope too
    assert.equal(byKey.status.value, 'published')
  })

  test('edit requires authentication', async ({ client }) => {
    const post = await createDraftPost()

    const response = await client.get(`/admin/posts/${post.id}/edit`).redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/login')
  })

  test('unknown record id returns 404', async ({ client }) => {
    const admin = await createAdmin()

    const response = await client.get('/admin/posts/9999/edit').withInertia().loginAs(admin)

    response.assertStatus(404)
  })

  test('update validates with VineJS and persists through the source', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await createDraftPost()

    const response = await client
      .put(`/admin/posts/${post.id}`)
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({
        title: 'Updated title',
        body: 'Updated body',
        status: 'published',
        publishedAt: '2026-07-20T10:30',
      })

    response.assertStatus(200)
    // the redirect carries a success flash the layout renders as a toast
    assert.equal((response.inertiaProps as any).flash.success, 'Post saved')

    await post.refresh()
    assert.equal(post.title, 'Updated title')
    assert.equal(post.status, 'published')
    assert.equal(post.publishedAt?.toFormat("yyyy-MM-dd'T'HH:mm"), '2026-07-20T10:30')
  })

  test('update rejects invalid payload and does not persist', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await createDraftPost()

    const response = await client
      .put(`/admin/posts/${post.id}`)
      .withCsrfToken()
      .loginAs(admin)
      .redirects(0)
      .json({ title: '', status: 'nope', publishedAt: null })

    response.assertStatus(302)

    await post.refresh()
    assert.equal(post.title, 'Hello')
    assert.equal(post.status, 'draft')
  })
})
