import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Comment from '#models/comment'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit relation manager (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('comments sit on the post, and a new one comes back to that post', async ({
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
    await Comment.create({
      authorName: 'Jordan Vaz',
      body: 'Already here',
      status: 'approved',
      postId: post.id,
    })

    await browserContext.loginAs(admin)
    const page = await visit(`/admin/posts/${post.id}/edit`)

    await page.getByRole('tab', { name: /Comments/ }).waitFor()
    await page.getByText('Already here').waitFor()

    await page.getByRole('link', { name: 'New' }).click()
    await page.locator('#authorName').waitFor()
    await page.locator('#authorName').fill('Ada Lovelace')
    await page.locator('#body').fill('Written from the post')
    await page.locator('#status').click()
    await page.getByRole('option', { name: 'Pending' }).click()
    await page.getByRole('button', { name: 'Save' }).click()
    await page.waitForURL(new RegExp(`/admin/posts/${post.id}/edit\\?relation=comments$`))

    await page.getByRole('table').getByText('Written from the post').waitFor()
    // Body sits on the Settings tab, which is mounted but hidden.
    assert.equal(await page.locator('#body').inputValue(), 'Body')
    assert.match(page.url(), new RegExp(`/admin/posts/${post.id}/edit\\?relation=comments$`))

    const saved = await Comment.findByOrFail('body', 'Written from the post')
    assert.equal(saved.postId, post.id)
    assert.equal(saved.status, 'pending')
  })

  test('searching comments keeps an unsaved publish date visible', async ({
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
      title: 'Draft',
      body: null,
      status: 'draft',
      publishedAt: null,
    })
    await Comment.create({
      authorName: 'Ada',
      body: 'A comment',
      status: 'pending',
      postId: post.id,
    })

    await browserContext.loginAs(admin)
    const page = await visit(`/admin/posts/${post.id}/edit`)

    assert.equal(await page.locator('#publishedAt').count(), 0)
    await page.locator('#status').click()
    await page.getByRole('option', { name: 'Published' }).click()
    await page.locator('#publishedAt').waitFor({ state: 'visible' })

    await page.getByPlaceholder('Search…').fill('Ada')
    await page.waitForURL(/rel(%5B|\[)q(%5D|\])=Ada/)

    assert.equal(await page.locator('#publishedAt').count(), 1)
    assert.equal(await page.locator('#title').inputValue(), 'Draft')
  })
})
