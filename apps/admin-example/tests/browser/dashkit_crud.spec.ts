import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit CRUD (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('full journey: index → create → edit redirect → index → delete', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await Post.create({ title: 'Existing', body: null, status: 'draft', publishedAt: null })

    await browserContext.loginAs(admin)

    // index lists the seeded post
    const page = await visit('/admin/posts')
    await page.getByRole('cell', { name: 'Existing' }).waitFor()

    // create a new post through the schema-driven form
    await page.getByRole('link', { name: 'New' }).click()
    await page.locator('#title').waitFor()
    await page.locator('#title').fill('Born in the browser')
    await page.locator('#status').click()
    await page.getByRole('option', { name: 'Draft' }).click()
    await page.getByRole('button', { name: 'Save' }).click()

    // store redirects to the edit page of the new record
    await page.waitForURL(/\/admin\/posts\/\d+\/edit$/)
    const created = await Post.findByOrFail('title', 'Born in the browser')

    // back on the index, both rows are present
    await page.goto(`${new URL(page.url()).origin}/admin/posts`)
    await page.getByRole('cell', { name: 'Born in the browser' }).waitFor()

    // delete it through the confirm dialog
    const row = page.getByRole('row', { name: /Born in the browser/ })
    await row.getByRole('button', { name: 'Delete' }).click()
    await page.getByRole('alertdialog').waitFor()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()

    // row disappears and the record is gone
    await page
      .getByRole('cell', { name: 'Born in the browser' })
      .waitFor({ state: 'detached' })
    assert.isNull(await Post.find(created.id))
  })
})
