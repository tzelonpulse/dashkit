import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Comment from '#models/comment'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit prebuilt delete (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('each surface has one Delete button', async ({ visit, browserContext, assert }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const post = await Post.create({
      title: 'Only draft',
      body: null,
      status: 'draft',
      publishedAt: null,
    })

    await browserContext.loginAs(admin)
    const edit = await visit(`/admin/posts/${post.id}/edit`)
    await edit.getByRole('button', { name: 'Delete', exact: true }).waitFor()
    assert.equal(await edit.getByRole('button', { name: 'Delete', exact: true }).count(), 1)

    const view = await visit(`/admin/posts/${post.id}`)
    await view.getByRole('button', { name: 'Delete', exact: true }).waitFor()
    assert.equal(await view.getByRole('button', { name: 'Delete', exact: true }).count(), 1)

    const index = await visit('/admin/posts')
    await index.getByRole('cell', { name: 'Only draft' }).waitFor()
    assert.equal(await index.getByRole('button', { name: 'Delete', exact: true }).count(), 1)

    await index.getByRole('checkbox', { name: 'Select all' }).click()
    await index.getByRole('button', { name: 'Delete selected', exact: true }).waitFor()
    assert.equal(await index.getByRole('button', { name: 'Delete selected', exact: true }).count(), 1)
    assert.equal(await index.getByRole('button', { name: 'Delete', exact: true }).count(), 1)
  })

  test('deleting from the index keeps the filter and the page', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await Post.createMany([
      { title: 'Page one', body: null, status: 'draft', publishedAt: null },
      { title: 'Page two', body: null, status: 'draft', publishedAt: null },
      { title: 'Published keep', body: null, status: 'published', publishedAt: null },
    ])

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts?perPage=1&page=2&sort=title&dir=asc&filter[status][]=draft')
    await page.getByRole('cell', { name: 'Page two' }).waitFor()

    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()

    await page.getByText('Post deleted').waitFor()
    await page.getByRole('cell', { name: 'Page two' }).waitFor({ state: 'detached' })
    assert.match(page.url(), /\/admin\/posts\?/)
    assert.match(page.url(), /page=2/)
    assert.match(page.url(), /sort=title/)
    assert.match(page.url(), /status/)
    assert.isNull(await Post.findBy('title', 'Page two'))
    assert.isNotNull(await Post.findBy('title', 'Page one'))
  })

  test('deleting a relation row stays on the owner edit page', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const post = await Post.create({
      title: 'Has comments',
      body: 'Body',
      status: 'draft',
      publishedAt: null,
    })
    const comment = await Comment.create({
      authorName: 'Ada',
      body: 'Already here',
      status: 'pending',
      postId: post.id,
    })

    await browserContext.loginAs(admin)
    const page = await visit(`/admin/posts/${post.id}/edit`)
    await page.getByRole('tab', { name: /Comments/ }).click()
    const row = page.getByRole('row', { name: /Already here/ })
    await row.waitFor()
    assert.equal(await row.getByRole('button', { name: 'Delete', exact: true }).count(), 1)

    await row.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()

    await page.getByText('Comment deleted').waitFor()
    await page.getByText('Already here').waitFor({ state: 'detached' })
    assert.match(page.url(), new RegExp(`/admin/posts/${post.id}/edit`))
    assert.isNull(await Comment.find(comment.id))
    assert.isNotNull(await Post.find(post.id))
    assert.equal(await page.locator('#title').inputValue(), 'Has comments')
  })
})
