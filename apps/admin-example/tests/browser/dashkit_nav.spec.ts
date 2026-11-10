import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Comment from '#models/comment'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit navigation (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('sidebar renders groups and badges, navigates, and marks the active item', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const post = await Post.create({ title: 'P', body: null, status: 'draft', publishedAt: null })
    await Comment.create({ authorName: 'A', body: 'pending!', status: 'pending', postId: post.id })

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')

    const sidebar = page.locator('aside')
    await sidebar.getByText('Dashkit Demo').waitFor()
    await sidebar.getByText('Content').waitFor()
    await sidebar.getByText('Catalog').waitFor()

    // moderation badge from the server closure
    assert.equal(await sidebar.getByRole('link', { name: /Comments/ }).innerText(), 'Comments\n1')

    // active state on the current resource
    const postsLink = sidebar.getByRole('link', { name: 'Posts' })
    assert.isTrue(
      ((await postsLink.getAttribute('class')) ?? '').split(/\s+/).includes('bg-sidebar-accent')
    )

    // navigate via the sidebar
    await sidebar.getByRole('link', { name: /Comments/ }).click()
    await page.waitForURL(/\/admin\/comments$/)
    await page.getByRole('cell', { name: 'pending!' }).waitFor()

    const commentsLink = page.locator('aside').getByRole('link', { name: /Comments/ })
    assert.isTrue(
      ((await commentsLink.getAttribute('class')) ?? '').split(/\s+/).includes('bg-sidebar-accent')
    )
  })
})
