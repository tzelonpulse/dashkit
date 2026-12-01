import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Comment from '#models/comment'
import Post from '#models/post'
import User from '#models/user'
import dashkit from '@tzelonpulse/dashkit/services/main'

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

function fieldKeys(nodes: Array<{ key?: string; children?: unknown[] }>): string[] {
  const keys: string[] = []
  for (const node of nodes) {
    if (node.children) keys.push(...fieldKeys(node.children as typeof nodes))
    else if (node.key) keys.push(node.key)
  }
  return keys
}

test.group('Dashkit relation managers', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('the edit page embeds only this post’s comments', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Owner',
      body: null,
      status: 'draft',
      publishedAt: null,
    })
    const other = await Post.create({
      title: 'Other',
      body: null,
      status: 'draft',
      publishedAt: null,
    })
    await Comment.create({
      authorName: 'Ada',
      body: 'On this post',
      status: 'pending',
      postId: post.id,
    })
    await Comment.create({
      authorName: 'Ada',
      body: 'Also here',
      status: 'approved',
      postId: post.id,
    })
    await Comment.create({
      authorName: 'Bea',
      body: 'Elsewhere',
      status: 'pending',
      postId: other.id,
    })

    const comments = dashkit.get('comments')
    const previousAuthorize = comments.authorize
    comments.authorize = ({ ability, record }) => {
      const status = (record as { status?: string } | undefined)?.status
      if ((ability === 'view' || ability === 'delete') && status === 'approved') return false
      return true
    }

    let relations: any
    let viewTable: any
    try {
      const edit = await client.get(`/admin/posts/${post.id}/edit`).withInertia().loginAs(admin)
      edit.assertStatus(200)
      relations = edit.inertiaProps.relations as any
      assert.equal(relations.active, 'comments')
      assert.equal(relations.tabs[0].label, 'Comments')
      assert.equal(relations.tabs[0].badge, 2)
      assert.deepEqual(
        relations.table.rows.map((row: { values: { body: string } }) => row.values.body).sort(),
        ['Also here', 'On this post']
      )
      assert.notInclude(
        relations.table.columns.map((column: { key: string }) => column.key),
        'postId'
      )
      assert.isTrue(relations.table.meta.abilities.create)
      assert.equal(
        relations.table.meta.urls.create,
        `/admin/posts/${post.id}/relations/comments/create`
      )

      const filtered = await client
        .get(`/admin/posts/${post.id}/edit`)
        .qs({ relation: 'comments', rel: { filter: { status: 'pending' } } })
        .withInertia()
        .loginAs(admin)
      const filteredRows = (filtered.inertiaProps.relations as any).table.rows
      assert.deepEqual(
        filteredRows.map((row: { values: { body: string } }) => row.values.body),
        ['On this post']
      )

      const view = await client.get(`/admin/posts/${post.id}`).withInertia().loginAs(admin)
      viewTable = (view.inertiaProps.relations as any).table
      assert.isFalse(viewTable.meta.abilities.create)
      assert.isFalse(viewTable.meta.abilities.update)
      assert.lengthOf(viewTable.meta.actions, 0)

      const pending = relations.table.rows.find(
        (row: { values: { status: string } }) => row.values.status === 'pending'
      )
      const approved = relations.table.rows.find(
        (row: { values: { status: string } }) => row.values.status === 'approved'
      )
      assert.deepEqual(pending.abilities, { view: true, update: true, delete: true })
      assert.include(pending.actions, 'delete')
      assert.include(pending.actions, 'approve')
      assert.isFalse(approved.abilities.view)
      assert.isTrue(approved.abilities.update)
      assert.isFalse(approved.abilities.delete)
      assert.notInclude(approved.actions, 'delete')
      assert.include(approved.actions, 'approve')

      const viewPending = viewTable.rows.find(
        (row: { values: { status: string } }) => row.values.status === 'pending'
      )
      const viewApproved = viewTable.rows.find(
        (row: { values: { status: string } }) => row.values.status === 'approved'
      )
      assert.deepEqual(viewPending.abilities, { view: true, update: false, delete: false })
      assert.deepEqual(viewPending.actions, [])
      assert.deepEqual(viewApproved.abilities, { view: false, update: false, delete: false })
      assert.deepEqual(viewApproved.actions, [])
    } finally {
      comments.authorize = previousAuthorize
    }
  })

  test('creating and updating through the relation forces the owner id', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Owner',
      body: null,
      status: 'draft',
      publishedAt: null,
    })
    const other = await Post.create({
      title: 'Other',
      body: null,
      status: 'draft',
      publishedAt: null,
    })
    const foreign = await Comment.create({
      authorName: 'Bea',
      body: 'Elsewhere',
      status: 'pending',
      postId: other.id,
    })

    const create = await client
      .get(`/admin/posts/${post.id}/relations/comments/create`)
      .withInertia()
      .loginAs(admin)
    create.assertInertiaComponent('dashkit/form')
    const schema = create.inertiaProps.schema as any
    assert.notInclude(fieldKeys(schema.layout), 'postId')
    assert.equal(schema.meta.submit.url, `/admin/posts/${post.id}/relations/comments`)
    assert.equal(schema.meta.back.url, `/admin/posts/${post.id}/edit?relation=comments`)

    const store = await client
      .post(`/admin/posts/${post.id}/relations/comments`)
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({
        authorName: 'Ada',
        body: 'Hello from the post',
        status: 'pending',
        postId: other.id,
      })
    store.assertStatus(200)
    assert.equal((store.inertiaProps as any).flash.success, 'Comment created')

    const created = await Comment.findByOrFail('body', 'Hello from the post')
    assert.equal(created.postId, post.id)

    const update = await client
      .put(`/admin/posts/${post.id}/relations/comments/${created.id}`)
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({
        authorName: 'Ada',
        body: 'Edited in place',
        status: 'approved',
        postId: other.id,
      })
    update.assertStatus(200)
    await created.refresh()
    assert.equal(created.body, 'Edited in place')
    assert.equal(created.postId, post.id)
    assert.equal(created.status, 'approved')

    const missing = await client
      .put(`/admin/posts/${post.id}/relations/comments/${foreign.id}`)
      .withCsrfToken()
      .loginAs(admin)
      .json({ authorName: 'Bea', body: 'Stolen', status: 'spam', postId: post.id })
    missing.assertStatus(404)
    await foreign.refresh()
    assert.equal(foreign.body, 'Elsewhere')
    assert.equal(foreign.postId, other.id)

    const remove = await client
      .delete(`/admin/posts/${post.id}/relations/comments/${created.id}`)
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
    remove.assertStatus(200)
    assert.isNull(await Comment.find(created.id))
  })

  test('rel[perPage] follows the child options and ignores the owner perPage', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Owner',
      body: null,
      status: 'draft',
      publishedAt: null,
    })
    await Comment.createMany(
      Array.from({ length: 6 }, (_, index) => ({
        authorName: 'Ada',
        body: `Note ${index + 1}`,
        status: 'pending' as const,
        postId: post.id,
      }))
    )

    const sized = await client
      .get(`/admin/posts/${post.id}/edit`)
      .qs({ perPage: 25, rel: { perPage: 5, page: 1 } })
      .withInertia()
      .loginAs(admin)
    sized.assertStatus(200)
    const comments = (sized.inertiaProps.relations as any).table
    assert.equal(comments.pagination.perPage, 5)
    assert.equal(comments.pagination.total, 6)
    assert.equal(comments.pagination.lastPage, 2)
    assert.lengthOf(comments.rows, 5)
    assert.deepEqual(comments.pagination.options, [5, 15, 25])

    const ownerOnly = await client
      .get(`/admin/posts/${post.id}/edit`)
      .qs({ perPage: 5 })
      .withInertia()
      .loginAs(admin)
    assert.equal((ownerOnly.inertiaProps.relations as any).table.pagination.perPage, 15)

    const tags = await client
      .get(`/admin/posts/${post.id}/edit`)
      .qs({ relation: 'relatedTags', rel: { perPage: 5 } })
      .withInertia()
      .loginAs(admin)
    const tagTable = (tags.inertiaProps.relations as any).table
    assert.equal(tagTable.resource, 'tags')
    assert.equal(tagTable.pagination.perPage, 15)
    assert.deepEqual(tagTable.pagination.options, [10, 15, 20])
  })
})
