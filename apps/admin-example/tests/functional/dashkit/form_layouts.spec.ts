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

test.group('Dashkit form layouts', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('create persists a value from each tab', async ({ client, assert }) => {
    const admin = await createAdmin()

    const response = await client
      .post('/admin/posts')
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({
        title: 'Both tabs',
        body: 'From settings',
        status: 'draft',
        publishedAt: null,
        featured: true,
        visibility: 'private',
      })

    response.assertStatus(200)
    const post = await Post.findByOrFail('title', 'Both tabs')
    assert.equal(post.body, 'From settings')
    assert.isTrue(post.featured)
    assert.equal(post.visibility, 'private')
  })

  test('update persists a value from each tab', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Hello',
      body: 'World',
      status: 'draft',
      publishedAt: null,
      featured: false,
      visibility: 'public',
    })

    const response = await client
      .put(`/admin/posts/${post.id}`)
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({
        title: 'Retitled',
        body: 'Edited in settings',
        status: 'draft',
        publishedAt: null,
        featured: true,
        visibility: 'members',
      })

    response.assertStatus(200)
    await post.refresh()
    assert.equal(post.title, 'Retitled')
    assert.equal(post.body, 'Edited in settings')
    assert.isTrue(post.featured)
    assert.equal(post.visibility, 'members')
  })
})
