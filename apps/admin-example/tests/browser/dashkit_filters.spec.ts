import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit table filters (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('picking a filter narrows the table; All clears it', async ({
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
      { title: 'Draft one', body: null, status: 'draft', publishedAt: null },
      { title: 'Draft two', body: null, status: 'draft', publishedAt: null },
      { title: 'Published one', body: null, status: 'published', publishedAt: null },
    ])

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    await page.getByRole('cell', { name: 'Published one' }).waitFor()

    // filter to drafts
    await page.getByRole('combobox').filter({ hasText: 'Status' }).click()
    await page.getByRole('option', { name: 'Draft', exact: true }).click()
    await page.waitForURL(/filter%5Bstatus%5D=draft|filter\[status\]=draft/)
    await page.getByRole('cell', { name: 'Published one' }).waitFor({ state: 'detached' })
    assert.equal(await page.getByRole('cell', { name: /Draft/ }).count(), 2)

    // back to All
    await page.getByRole('combobox').filter({ hasText: 'Status' }).click()
    await page.getByRole('option', { name: 'All' }).click()
    await page.getByRole('cell', { name: 'Published one' }).waitFor()
  })
})
