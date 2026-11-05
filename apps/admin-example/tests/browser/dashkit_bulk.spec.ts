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

    // The prebuilt toast already names the skip, so there is no second info toast.
    await page.getByText('2 posts deleted, 1 skipped').waitFor()
    assert.equal(await page.getByText('1 record(s) skipped (not authorized)').count(), 0)

    // table refreshed: only the published post remains, selection cleared
    await page.getByRole('cell', { name: 'Draft one' }).waitFor({ state: 'detached' })
    await page.getByRole('cell', { name: 'Published one' }).waitFor()
    assert.equal(await page.getByText('selected').count(), 0)

    assert.equal(
      await Post.query()
        .count('* as total')
        .then((r) => Number(r[0].$extras.total)),
      1
    )
  })

  test('selection clears on the next page and when a filter changes', async ({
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
      ...Array.from({ length: 10 }, (_, index) => ({
        title: `Draft ${String(index + 1).padStart(2, '0')}`,
        body: null,
        status: 'draft' as const,
        publishedAt: null,
        visibility: 'public' as const,
      })),
      ...Array.from({ length: 10 }, (_, index) => ({
        title: `Published ${String(index + 1).padStart(2, '0')}`,
        body: null,
        status: 'published' as const,
        publishedAt: null,
        visibility: 'public' as const,
      })),
    ])

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    await page.getByRole('cell', { name: 'Draft 01' }).waitFor()
    await page.getByText('20 records · page 1 of 2').waitFor()

    await page.getByRole('checkbox', { name: 'Select all' }).click()
    await page.getByText('15 selected').waitFor()
    await page.getByRole('button', { name: 'Delete selected' }).waitFor()

    await page.getByRole('button', { name: 'Next' }).click()
    await page.getByRole('cell', { name: 'Published 10' }).waitFor()
    await page.getByText('20 records · page 2 of 2').waitFor()
    await page.getByRole('cell', { name: 'Draft 01' }).waitFor({ state: 'detached' })
    assert.equal(await page.getByText(/\d+ selected/).count(), 0)
    assert.equal(await page.getByRole('button', { name: 'Delete selected' }).count(), 0)

    await page.getByRole('button', { name: 'Previous' }).click()
    await page.getByRole('cell', { name: 'Draft 01' }).waitFor()
    await page.getByRole('checkbox', { name: 'Select all' }).click()
    await page.getByText('15 selected').waitFor()

    await page.getByRole('button', { name: /^Status:/ }).click()
    await page.getByRole('checkbox', { name: 'Published' }).click()
    await page.waitForURL(/published/)
    await page.getByRole('cell', { name: 'Published 01' }).waitFor()
    await page.getByRole('cell', { name: 'Draft 01' }).waitFor({ state: 'detached' })
    assert.equal(await page.getByText(/\d+ selected/).count(), 0)
    assert.equal(await page.getByRole('button', { name: 'Delete selected' }).count(), 0)
  })
})
