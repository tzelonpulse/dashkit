import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'
import { findSchemaNode } from '#tests/helpers/find_schema_node'

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

test.group('Dashkit relation-select', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('rel endpoint searches the related model through source.options', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    await User.create({ fullName: 'Jordan Vaz', email: 'jordan@example.com', password: 'x' })
    await User.create({ fullName: 'Sam Rivera', email: 'sam@example.com', password: 'x' })

    const response = await client.get('/admin/posts/rel/authorId').qs({ q: 'jo' }).loginAs(admin)

    response.assertStatus(200)
    const options = response.body() as Array<{ value: number; label: string }>
    assert.deepEqual(
      options.map((option) => option.label),
      ['Jordan Vaz']
    )
  })

  test('edit schema pre-resolves valueLabel for the current author', async ({ client, assert }) => {
    const admin = await createAdmin()
    const author = await User.create({
      fullName: 'Jordan Vaz',
      email: 'jordan@example.com',
      password: 'x',
    })
    const post = await Post.create({
      title: 'Authored',
      body: null,
      status: 'draft',
      publishedAt: null,
      authorId: author.id,
    })

    const response = await client.get(`/admin/posts/${post.id}/edit`).withInertia().loginAs(admin)

    const schema = response.inertiaProps.schema as any
    const authorNode = findSchemaNode(schema.layout, 'authorId')

    assert.equal(authorNode.type, 'relation-select')
    assert.equal(authorNode.value, author.id)
    assert.equal(authorNode.valueLabel, 'Jordan Vaz')
    assert.equal(authorNode.source.endpoint, '/admin/posts/rel/authorId')
    assert.isTrue(authorNode.searchable)
  })

  test('update persists the picked author through the source', async ({ client, assert }) => {
    const admin = await createAdmin()
    const author = await User.create({
      fullName: 'Sam Rivera',
      email: 'sam@example.com',
      password: 'x',
    })
    const post = await Post.create({
      title: 'Unowned',
      body: null,
      status: 'draft',
      publishedAt: null,
      authorId: null,
    })

    const response = await client
      .put(`/admin/posts/${post.id}`)
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({
        title: 'Unowned',
        body: null,
        status: 'draft',
        publishedAt: null,
        authorId: author.id,
      })

    response.assertStatus(200)
    await post.refresh()
    assert.equal(post.authorId, author.id)
  })
})
