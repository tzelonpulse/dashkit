import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit authorization (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('unauthorized buttons are hidden; authorized ones remain', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const published = await Post.create({
      title: 'Published piece',
      body: null,
      status: 'published',
      publishedAt: null,
    })
    const draft = await Post.create({
      title: 'Draft piece',
      body: null,
      status: 'draft',
      publishedAt: null,
    })

    await browserContext.loginAs(admin)

    // published post: policy denies delete → the action button is gone
    const page = await visit(`/admin/posts/${published.id}/edit`)
    await page.getByRole('button', { name: 'Change author' }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Delete', exact: true }).count(), 0)

    // draft post: delete allowed → button present
    await page.goto(`http://localhost:${new URL(page.url()).port}/admin/posts/${draft.id}/edit`)
    await page.getByRole('button', { name: 'Delete', exact: true }).waitFor()

    // products: create denied → no New button on the index
    await page.goto(`http://localhost:${new URL(page.url()).port}/admin/products`)
    await page.getByRole('cell', { name: 'Keyboard' }).waitFor()
    assert.equal(await page.getByRole('link', { name: 'New' }).count(), 0)
  })
})
