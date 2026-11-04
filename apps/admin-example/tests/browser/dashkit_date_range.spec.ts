import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { DateTime } from 'luxon'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit date range filter (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('set a date range, remove one chip, then reset', async ({ visit, browserContext, assert }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await Post.createMany([
      {
        title: 'October first',
        body: null,
        status: 'draft',
        publishedAt: DateTime.fromISO('2026-10-01T08:00:00.000Z'),
        visibility: 'public',
      },
      {
        title: 'October fifteenth',
        body: null,
        status: 'draft',
        publishedAt: DateTime.fromISO('2026-10-15T12:00:00.000Z'),
        visibility: 'public',
      },
      {
        title: 'October sixteenth',
        body: null,
        status: 'draft',
        publishedAt: DateTime.fromISO('2026-10-16T08:00:00.000Z'),
        visibility: 'public',
      },
    ])

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    await page.getByRole('cell', { name: 'October sixteenth' }).waitFor()

    await page.getByRole('button', { name: /^Published:/ }).click()
    await page.getByLabel('From').fill('2026-10-01')
    await page.getByLabel('Until').fill('2026-10-15')
    await page.waitForURL(/until/)
    await page.getByRole('cell', { name: 'October sixteenth' }).waitFor({ state: 'detached' })
    await page.getByRole('cell', { name: 'October first' }).waitFor()
    await page.getByRole('cell', { name: 'October fifteenth' }).waitFor()

    const untilChip = page.getByRole('button', { name: 'Remove Published until Oct 15, 2026 filter' })
    await untilChip.waitFor()
    await page.getByRole('button', { name: 'Remove Published from Oct 1, 2026 filter' }).waitFor()

    await untilChip.click()
    await page.waitForURL(/until(%5D|])=(&|$)/)
    await page.getByRole('cell', { name: 'October sixteenth' }).waitFor()
    assert.equal(
      await page.getByRole('button', { name: 'Remove Published until Oct 15, 2026 filter' }).count(),
      0
    )
    await page.getByRole('button', { name: 'Remove Published from Oct 1, 2026 filter' }).waitFor()

    await page.getByRole('button', { name: 'Reset filters' }).click()
    await page.waitForURL((url) => !url.search.includes('filter'))
    await page.getByRole('cell', { name: 'October sixteenth' }).waitFor()
    await page.getByRole('button', { name: 'Remove Visibility: Public filter' }).waitFor()
    assert.equal(
      await page.getByRole('button', { name: 'Remove Published from Oct 1, 2026 filter' }).count(),
      0
    )
  })
})
