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

test.group('Dashkit navigation', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('every full page render carries the NavSchema with groups and badges', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await Post.create({ title: 'P', body: null, status: 'draft', publishedAt: null })
    await Comment.createMany([
      { authorName: 'A', body: 'one', status: 'pending', postId: post.id },
      { authorName: 'B', body: 'two', status: 'pending', postId: post.id },
      { authorName: 'C', body: 'three', status: 'approved', postId: post.id },
    ])

    const response = await client.get('/admin/posts').withInertia().loginAs(admin)

    const nav = (response.inertiaProps as any).nav
    assert.equal(nav.brand, 'Dashkit Demo')

    const byLabel = Object.fromEntries(nav.items.map((item: any) => [item.label, item]))
    assert.deepEqual(byLabel.Posts, { label: 'Posts', url: '/admin/posts', group: 'Content' })
    assert.deepEqual(byLabel.Comments, {
      label: 'Comments',
      url: '/admin/comments',
      group: 'Content',
      badge: 2,
    })
    assert.deepEqual(byLabel.Products, {
      label: 'Products',
      url: '/admin/products',
      group: 'Catalog',
    })

    // sorted: Content group (posts sort 1, comments sort 2) before Catalog
    assert.deepEqual(
      nav.items.map((item: any) => item.label),
      ['Dashboard', 'Posts', 'Comments', 'Products', 'Tags', 'Vendors', 'Settings']
    )

    // form pages carry it too
    const edit = await client.get(`/admin/posts/${post.id}/edit`).withInertia().loginAs(admin)
    assert.equal((edit.inertiaProps as any).nav.brand, 'Dashkit Demo')
  })
})
