import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import testUtils from '@adonisjs/core/services/test_utils'
import { defineResource, type DataSource } from 'dashkit'
import dashkit from 'dashkit/services/main'
import Post from '#models/post'
import User from '#models/user'

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

async function createPost(status: 'draft' | 'published') {
  return Post.create({ title: `A ${status} post`, body: null, status, publishedAt: null })
}

test.group('Dashkit authorization', (group) => {
  group.setup(async () => {
    await testUtils.db().migrate()

    // a resource whose viewAny is denied — must vanish from nav and 403 on index
    dashkit.register([
      defineResource({
        name: 'forbidden-things',
        authorize: ({ ability }) => ability !== 'viewAny',
        source: {} as DataSource,
        transformer: (record) => record as Record<string, unknown>,
        validator: vine.object({}),
        form: () => [],
        table: () => [],
      }),
    ])
  })

  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('server enforcement: deleting a published post is 403, draft is allowed', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const published = await createPost('published')

    const denied = await client
      .post('/admin/posts/actions/delete')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: published.id })

    denied.assertStatus(403)
    assert.isNotNull(await Post.find(published.id))

    const draft = await createPost('draft')
    const allowed = await client
      .post('/admin/posts/actions/delete')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: draft.id })

    allowed.assertStatus(200)
    assert.isNull(await Post.find(draft.id))
  })

  test('UI truth-telling: published post schema hides delete, keeps changeAuthor', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const published = await createPost('published')

    const response = await client
      .get(`/admin/posts/${published.id}/edit`)
      .withInertia()
      .loginAs(admin)

    const schema = response.inertiaProps.schema as any
    assert.deepEqual(schema.meta.abilities, { update: true, delete: false })
    assert.deepEqual(
      schema.meta.actions.map((spec: any) => spec.name),
      ['changeAuthor']
    )

    const draft = await createPost('draft')
    const draftResponse = await client
      .get(`/admin/posts/${draft.id}/edit`)
      .withInertia()
      .loginAs(admin)
    assert.deepEqual(
      (draftResponse.inertiaProps.schema as any).meta.actions.map((spec: any) => spec.name),
      ['delete', 'changeAuthor']
    )
  })

  test('products: create denied — hidden from table meta, 403 on the routes', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const index = await client.get('/admin/products').withInertia().loginAs(admin)
    assert.isFalse((index.inertiaProps.table as any).meta.abilities.create)

    const createPage = await client.get('/admin/products/create').withInertia().loginAs(admin)
    createPage.assertStatus(403)

    const store = await client
      .post('/admin/products')
      .withCsrfToken()
      .loginAs(admin)
      .json({ name: 'Nope', category: 'toys' })
    store.assertStatus(403)
  })

  test('viewAny: denied resource is 403 on index and absent from the nav', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const index = await client.get('/admin/forbidden-things').withInertia().loginAs(admin)
    index.assertStatus(403)

    const posts = await client.get('/admin/posts').withInertia().loginAs(admin)
    const labels = ((posts.inertiaProps as any).nav.items as Array<{ label: string }>).map(
      (item) => item.label
    )
    assert.notInclude(labels, 'Forbidden things')
  })
})
