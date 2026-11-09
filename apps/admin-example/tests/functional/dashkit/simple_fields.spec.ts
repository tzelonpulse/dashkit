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

test.group('Dashkit simple field types', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('edit schema carries the new nodes with typed values', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Configured',
      body: null,
      status: 'draft',
      publishedAt: null,
      featured: true,
      allowComments: false,
      visibility: 'members',
      tags: ['news', 'tips'],
      internalRef: 'crm-77',
    })

    const response = await client.get(`/admin/posts/${post.id}/edit`).withInertia().loginAs(admin)

    const schema = response.inertiaProps.schema as any
    const featured = findSchemaNode(schema.layout, 'featured')
    const allowComments = findSchemaNode(schema.layout, 'allowComments')
    const visibility = findSchemaNode(schema.layout, 'visibility')
    const tags = findSchemaNode(schema.layout, 'tags')
    const internalRef = findSchemaNode(schema.layout, 'internalRef')

    assert.equal(featured.type, 'toggle')
    assert.equal(featured.value, true)
    assert.equal(allowComments.type, 'checkbox')
    assert.equal(allowComments.value, false)
    assert.equal(visibility.type, 'radio')
    assert.equal(visibility.value, 'members')
    assert.lengthOf(visibility.options, 3)
    assert.equal(tags.type, 'checkbox-list')
    assert.deepEqual(tags.value, ['news', 'tips'])
    assert.equal(internalRef.type, 'hidden')
    assert.equal(internalRef.value, 'crm-77')
  })

  test('update persists booleans, radio choice, tag array — hidden survives untouched', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Configured',
      body: null,
      status: 'draft',
      publishedAt: null,
      featured: false,
      allowComments: true,
      visibility: 'public',
      tags: [],
      internalRef: 'crm-77',
    })

    const response = await client
      .put(`/admin/posts/${post.id}`)
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({
        title: 'Configured',
        status: 'draft',
        publishedAt: null,
        featured: true,
        allowComments: false,
        visibility: 'private',
        tags: ['release', 'deep-dive'],
        internalRef: 'crm-77',
      })

    response.assertStatus(200)
    await post.refresh()
    assert.isTrue(post.featured)
    assert.isFalse(post.allowComments)
    assert.equal(post.visibility, 'private')
    assert.deepEqual(post.tags, ['release', 'deep-dive'])
    assert.equal(post.internalRef, 'crm-77')
  })

  test('invalid tag values are rejected by the validator', async ({ client }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Configured',
      body: null,
      status: 'draft',
      publishedAt: null,
    })

    const response = await client
      .put(`/admin/posts/${post.id}`)
      .withCsrfToken()
      .loginAs(admin)
      .header('accept', 'application/json')
      .json({ title: 'Configured', status: 'draft', publishedAt: null, tags: ['not-a-tag'] })

    response.assertStatus(422)
  })
})
