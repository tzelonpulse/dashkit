import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

function markedActive(className: string | null): boolean {
  return (className ?? '').split(/\s+/).includes('bg-sidebar-accent')
}

test.group('Dashkit dashboard (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('stats render and a stat opens its filtered list', async ({ visit, browserContext, assert }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await Post.create({ title: 'Waiting draft', body: null, status: 'draft', publishedAt: null })
    await Post.create({ title: 'Live post', body: null, status: 'published', publishedAt: null })

    await browserContext.loginAs(admin)
    const page = await visit('/admin')

    await page.getByRole('heading', { name: 'Dashboard' }).waitFor()
    const drafts = page.getByRole('link', { name: /Drafts/ })
    await drafts.waitFor()
    await page.getByText('Waiting for review').waitFor()
    await page.getByRole('link', { name: /Published/ }).waitFor()
    await page.getByRole('link', { name: /In the catalog/ }).waitFor()

    const dashboardLink = page.locator('aside').getByRole('link', { name: 'Dashboard' })
    assert.isTrue(markedActive(await dashboardLink.getAttribute('class')))

    await drafts.click()
    await page.waitForURL(/\/admin\/posts\?.*filter\[status]\[\]=draft/)
    await page.getByRole('cell', { name: 'Waiting draft' }).waitFor()
    assert.equal(await page.getByRole('cell', { name: 'Live post' }).count(), 0)

    const dashboardAfter = page.locator('aside').getByRole('link', { name: 'Dashboard' })
    assert.isFalse(markedActive(await dashboardAfter.getAttribute('class')))
    const postsLink = page.locator('aside').getByRole('link', { name: 'Posts' })
    assert.isTrue(markedActive(await postsLink.getAttribute('class')))
  })
})
