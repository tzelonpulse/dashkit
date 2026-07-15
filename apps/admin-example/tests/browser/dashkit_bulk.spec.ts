import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit bulk actions (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('select rows, run bulk delete — published skipped, selection cleared', async ({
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

    // select everything via the header checkbox → the bulk bar appears
    await page.getByRole('checkbox', { name: 'Select all' }).click()
    await page.getByText('3 selected').waitFor()

    await page.getByRole('button', { name: 'Delete selected' }).click()
    await page.getByRole('alertdialog').waitFor()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete selected' }).click()

    // success toast + per-record-authorization info toast
    await page.getByText('2 post(s) deleted').waitFor()
    await page.getByText('1 record(s) skipped (not authorized)').waitFor()

    // table refreshed: only the published post remains, selection cleared
    await page.getByRole('cell', { name: 'Draft one' }).waitFor({ state: 'detached' })
    await page.getByRole('cell', { name: 'Published one' }).waitFor()
    assert.equal(await page.getByText('selected').count(), 0)

    assert.equal(await Post.query().count('* as total').then((r) => Number(r[0].$extras.total)), 1)
  })
})
