import { mkdir } from 'node:fs/promises'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit column summaries (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('the summary row changes when a filter changes', async ({ visit, browserContext, assert }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await Post.createMany([
      {
        title: 'Published essay',
        body: null,
        status: 'published',
        publishedAt: null,
        visibility: 'public',
        price: '10.00',
      },
      {
        title: 'Draft essay',
        body: null,
        status: 'draft',
        publishedAt: null,
        visibility: 'public',
        price: '40.00',
      },
    ])

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    await page.setViewportSize({ width: 1440, height: 900 })
    const summary = page.getByRole('row').filter({ hasText: 'Sum' })
    await summary.getByText('$50.00').waitFor()
    await summary.getByText('$25.00').waitFor()
    await summary.getByText('2', { exact: true }).waitFor()

    await mkdir('/opt/cursor/artifacts', { recursive: true })
    await page.screenshot({ path: '/opt/cursor/artifacts/summaries-all.png', fullPage: true })

    await page.getByRole('button', { name: /^Status:/ }).click()
    await page.getByRole('checkbox', { name: 'Published' }).click()
    await page.waitForURL(/published/)
    await page.getByRole('cell', { name: 'Published essay' }).waitFor()
    await page.getByRole('cell', { name: 'Draft essay' }).waitFor({ state: 'detached' })
    const filtered = await summary.innerText()
    assert.include(filtered, '$10.00')
    assert.notInclude(filtered, '$50.00')
    assert.notInclude(filtered, '$25.00')
    const posts = await page.getByRole('cell').filter({ hasText: 'Posts' }).innerText()
    assert.include(posts, '1')
    assert.notInclude(posts, '2')

    await page.screenshot({ path: '/opt/cursor/artifacts/summaries-filtered.png', fullPage: true })
  })

  test('an empty set shows an em dash for sum and average', async ({ visit, browserContext, assert }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await Post.create({
      title: 'Kept',
      body: null,
      status: 'published',
      publishedAt: null,
      visibility: 'public',
      price: '10.00',
    })

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts?q=no-such-title&filter[visibility]=')
    await page.getByRole('heading', { name: 'No posts match your search' }).waitFor()
    const summaries = page.getByRole('region', { name: 'Column summaries' })
    await summaries.getByText('Sum', { exact: true }).waitFor()
    await summaries.getByText('Average', { exact: true }).waitFor()
    assert.equal(await summaries.getByText('—', { exact: true }).count(), 2)
    await summaries.getByText('Posts', { exact: true }).waitFor()
    await summaries.getByText('0', { exact: true }).waitFor()

    await mkdir('/opt/cursor/artifacts', { recursive: true })
    await page.screenshot({ path: '/opt/cursor/artifacts/summaries-empty.png', fullPage: true })
  })
})
