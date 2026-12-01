import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import testUtils from '@adonisjs/core/services/test_utils'
import { ApiSource, actions, column, defineResource, field, type DataSource } from '@tzelonpulse/dashkit'
import dashkit from '@tzelonpulse/dashkit/services/main'
import { startProductsStub } from '#tests/helpers/products_stub'
import Comment from '#models/comment'
import Post from '#models/post'
import User from '#models/user'

interface Note {
  id: number
  title: string
}

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

const notes: Note[] = []
let noteMode: 'go' | 'cancel' | 'explode' = 'go'

const noteSource: DataSource<Note> = {
  async list(params) {
    return { rows: notes, total: notes.length, page: params.page, perPage: params.perPage }
  },
  async find(id) {
    return notes.find((note) => note.id === Number(id)) ?? null
  },
  async create(input) {
    const note = { id: notes.length + 1, title: String(input.title ?? '') }
    notes.push(note)
    return note
  },
  async update() {
    throw new Error('unused')
  },
  async delete(id) {
    const index = notes.findIndex((note) => note.id === Number(id))
    if (index >= 0) notes.splice(index, 1)
  },
}

const stories: Note[] = [{ id: 1, title: 'Once' }]
const storySource: DataSource<Note> = {
  async list(params) {
    return { rows: stories, total: stories.length, page: params.page, perPage: params.perPage }
  },
  async find(id) {
    return stories.find((row) => row.id === Number(id)) ?? null
  },
  async create() {
    throw new Error('unused')
  },
  async update() {
    throw new Error('unused')
  },
  async delete(id) {
    const index = stories.findIndex((row) => row.id === Number(id))
    if (index >= 0) stories.splice(index, 1)
  },
}

test.group('Dashkit prebuilt delete', (group) => {
  group.setup(async () => {
    await testUtils.db().migrate()
    const stub = await startProductsStub()
    dashkit.register([
      defineResource({
        name: 'gadgets',
        nav: { hidden: true },
        source: new ApiSource(stub.url),
        transformer: (product) => ({ name: product.name }),
        validator: vine.object({ name: vine.string() }),
        form: () => [field.text('name')],
        table: () => [column('name')],
        actions: () => [actions.delete(), actions.bulkDelete()],
      }),
      defineResource({
        name: 'stories',
        nav: { label: 'Articles', hidden: true },
        source: storySource,
        transformer: (row) => ({ title: row.title }),
        validator: vine.object({ title: vine.string() }),
        form: () => [field.text('title')],
        table: () => [column('title')],
      }),
      defineResource({
        name: 'keepsakes',
        nav: { hidden: true },
        source: noteSource,
        transformer: (note) => ({ title: note.title }),
        validator: vine.object({ title: vine.string() }),
        form: () => [field.text('title')],
        table: () => [column('title')],
        actions: () => [
          actions.delete<Note>().before((ctx) => {
            if (noteMode === 'cancel') ctx.cancel('Keep it')
            if (noteMode === 'explode') throw new Error('disk full')
          }),
        ],
      }),
    ])
    return async () => {
      await stub[Symbol.asyncDispose]()
    }
  })

  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('a record-page delete redirects to the index', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'From the record',
      body: null,
      status: 'draft',
      publishedAt: null,
    })

    const response = await client
      .post('/admin/posts/actions/delete')
      .withInertia()
      .header('Referer', `/admin/posts/${post.id}/edit`)
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: post.id, context: 'record' })

    response.assertStatus(200)
    assert.include(String(response.body().url), '/admin/posts')
    assert.notInclude(String(response.body().url), '/edit')
    assert.equal(
      (response.inertiaProps as { flash?: { success?: string } }).flash?.success,
      'Post deleted'
    )
    assert.isNull(await Post.find(post.id))
  })

  test('a table delete redirects back and flashes the toast', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'From the table',
      body: null,
      status: 'draft',
      publishedAt: null,
    })

    const response = await client
      .post('/admin/posts/actions/delete')
      .withInertia()
      .header('Referer', '/admin/posts?page=2')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: post.id, context: 'table' })

    response.assertStatus(200)
    assert.include(String(response.body().url), '/admin/posts')
    assert.include(String(response.body().url), 'page=2')
    assert.equal(
      (response.inertiaProps as { flash?: { success?: string } }).flash?.success,
      'Post deleted'
    )
    assert.isNull(await Post.find(post.id))
  })

  test('comment delete uses the prebuilt redirect and toast', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Host',
      body: null,
      status: 'draft',
      publishedAt: null,
    })
    const comment = await Comment.create({
      authorName: 'Ada',
      body: 'Remove me',
      status: 'pending',
      postId: post.id,
    })

    const response = await client
      .post('/admin/comments/actions/delete')
      .withInertia()
      .header('Referer', `/admin/posts/${post.id}/edit`)
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: comment.id, context: 'record' })

    response.assertStatus(200)
    assert.include(String(response.body().url), '/admin/comments')
    assert.equal(
      (response.inertiaProps as { flash?: { success?: string } }).flash?.success,
      'Comment deleted'
    )
    assert.isNull(await Comment.find(comment.id))
  })

  test('ApiSource delete calls source.delete and redirects to that resource index', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const response = await client
      .post('/admin/gadgets/actions/delete')
      .withInertia()
      .header('Referer', '/admin/gadgets/20/edit')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: 20, context: 'record' })

    response.assertStatus(200)
    assert.include(String(response.body().url), '/admin/gadgets')
    assert.equal(
      (response.inertiaProps as { flash?: { success?: string } }).flash?.success,
      'Gadget deleted'
    )

    const missing = await client.get('/admin/gadgets/20/edit').withInertia().loginAs(admin)
    missing.assertStatus(404)
  })

  test('ApiSource bulk delete removes each selected id', async ({ client, assert }) => {
    const admin = await createAdmin()

    const response = await client
      .post('/admin/gadgets/actions/bulkDelete')
      .withInertia()
      .header('Referer', '/admin/gadgets')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordIds: [21, 22], context: 'table' })

    response.assertStatus(200)
    assert.equal(
      (response.inertiaProps as { flash?: { success?: string } }).flash?.success,
      '2 gadgets deleted'
    )

    const first = await client.get('/admin/gadgets/21').loginAs(admin)
    const second = await client.get('/admin/gadgets/22').loginAs(admin)
    first.assertStatus(404)
    second.assertStatus(404)
  })

  test('destroy flash uses the nav label singular', async ({ client, assert }) => {
    const admin = await createAdmin()
    stories.splice(0, stories.length, { id: 1, title: 'Once' })

    const response = await client
      .delete('/admin/stories/1')
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)

    response.assertStatus(200)
    assert.equal((response.inertiaProps as { flash?: { success?: string } }).flash?.success, 'Article deleted')
    assert.deepEqual(stories, [])
  })

  test('before cancel flashes an error, redirects back, and deletes nothing', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    noteMode = 'cancel'
    notes.splice(0, notes.length, { id: 7, title: 'Kept' })

    const response = await client
      .post('/admin/keepsakes/actions/delete')
      .withInertia()
      .header('Referer', '/admin/keepsakes/7/edit')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: 7, context: 'record' })

    response.assertStatus(200)
    assert.include(String(response.body().url), '/admin/keepsakes/7/edit')
    assert.equal((response.inertiaProps as { flash?: { error?: string } }).flash?.error, 'Keep it')
    assert.deepEqual(notes, [{ id: 7, title: 'Kept' }])
  })

  test('a throw in before stays a 500 and deletes nothing', async ({ client, assert }) => {
    const admin = await createAdmin()
    noteMode = 'explode'
    notes.splice(0, notes.length, { id: 8, title: 'Still here' })

    const response = await client
      .post('/admin/keepsakes/actions/delete')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: 8, context: 'table' })

    response.assertStatus(500)
    assert.deepEqual(notes, [{ id: 8, title: 'Still here' }])
  })
})
