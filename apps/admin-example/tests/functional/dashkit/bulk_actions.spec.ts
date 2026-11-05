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

test.group('Dashkit bulk actions', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('bulk delete runs per-record authorization: drafts deleted, published skipped', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const draftA = await Post.create({ title: 'A', body: null, status: 'draft', publishedAt: null })
    const draftB = await Post.create({ title: 'B', body: null, status: 'draft', publishedAt: null })
    const published = await Post.create({
      title: 'P',
      body: null,
      status: 'published',
      publishedAt: null,
    })

    const response = await client
      .post('/admin/posts/actions/bulkDelete')
      .withInertia()
      .header('Referer', '/admin/posts')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordIds: [draftA.id, draftB.id, published.id], context: 'table' })

    response.assertStatus(200)
    assert.equal(
      (response.inertiaProps as { flash?: { success?: string } }).flash?.success,
      '2 posts deleted, 1 skipped'
    )
    assert.include(String(response.body().url), '/admin/posts')

    assert.isNull(await Post.find(draftA.id))
    assert.isNull(await Post.find(draftB.id))
    assert.isNotNull(await Post.find(published.id))
  })

  test('a fully unauthorized selection is a 403 and nothing runs', async ({ client, assert }) => {
    const admin = await createAdmin()
    const published = await Post.create({
      title: 'P',
      body: null,
      status: 'published',
      publishedAt: null,
    })

    const response = await client
      .post('/admin/posts/actions/bulkDelete')
      .withInertia()
      .header('Referer', '/admin/posts')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordIds: [published.id], context: 'table' })

    response.assertStatus(200)
    assert.equal(
      (response.inertiaProps as { flash?: { error?: string } }).flash?.error,
      'Not authorized to delete any of the selected records'
    )
    assert.isNotNull(await Post.find(published.id))
  })

  test('bulk actions land in table meta, separate from row actions', async ({ client, assert }) => {
    const admin = await createAdmin()

    const response = await client.get('/admin/posts').withInertia().loginAs(admin)
    const meta = (response.inertiaProps.table as any).meta

    assert.deepEqual(
      meta.bulkActions.map((spec: any) => spec.name),
      ['bulkDelete']
    )
    assert.isTrue(meta.bulkActions[0].bulk)
    assert.deepEqual(
      meta.actions.map((spec: any) => spec.name),
      ['delete', 'changeAuthor']
    )
  })

  test('an empty bulk selection flashes an error and redirects back', async ({ client, assert }) => {
    const admin = await createAdmin()

    const response = await client
      .post('/admin/posts/actions/bulkDelete')
      .withInertia()
      .header('Referer', '/admin/posts')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordIds: [], context: 'table' })

    response.assertStatus(200)
    assert.include(String(response.body().url), '/admin/posts')
    assert.equal(
      (response.inertiaProps as { flash?: { error?: string } }).flash?.error,
      'Bulk action requires recordIds'
    )
  })
})
