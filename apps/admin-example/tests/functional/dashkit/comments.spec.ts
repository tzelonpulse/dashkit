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

test.group('Dashkit comments resource (second resource smoke)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('the whole generic machinery works for a resource added in one file', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Commented post',
      body: null,
      status: 'published',
      publishedAt: null,
    })
    const comment = await Comment.create({
      authorName: 'Jordan Vaz',
      body: 'First!',
      status: 'pending',
      postId: post.id,
    })

    // index
    const index = await client.get('/admin/comments').withInertia().loginAs(admin)
    index.assertInertiaComponent('dashkit/index')
    const table = index.inertiaProps.table as any
    assert.equal(table.pagination.total, 1)
    assert.equal(table.rows[0].values.authorName, 'Jordan Vaz')

    // edit — relation to post resolves valueLabel from the post title
    const edit = await client.get(`/admin/comments/${comment.id}/edit`).withInertia().loginAs(admin)
    const schema = edit.inertiaProps.schema as any
    const postField = schema.layout[0].children.find((child: any) => child.key === 'postId')
    assert.equal(postField.valueLabel, 'Commented post')

    // rel endpoint searches posts by title
    const rel = await client.get('/admin/comments/rel/postId').qs({ q: 'commented' }).loginAs(admin)
    assert.deepEqual(
      (rel.body() as Array<{ label: string }>).map((option) => option.label),
      ['Commented post']
    )

    // update through the generic controller + validator
    const update = await client
      .put(`/admin/comments/${comment.id}`)
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({ authorName: 'Jordan Vaz', body: 'Edited!', status: 'approved', postId: post.id })
    update.assertStatus(200)
    await comment.refresh()
    assert.equal(comment.body, 'Edited!')
    assert.equal(comment.status, 'approved')

    // the approve action (plain, no confirm/form)
    const fresh = await Comment.create({
      authorName: 'Sam',
      body: 'Approve me',
      status: 'pending',
      postId: post.id,
    })
    const approve = await client
      .post('/admin/comments/actions/approve')
      .withInertia()
      .header('Referer', '/admin/comments')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: fresh.id, context: 'table' })
    approve.assertStatus(200)
    assert.equal(
      (approve.inertiaProps as { flash?: { success?: string } }).flash?.success,
      'Comment approved'
    )
    await fresh.refresh()
    assert.equal(fresh.status, 'approved')
  })
})
