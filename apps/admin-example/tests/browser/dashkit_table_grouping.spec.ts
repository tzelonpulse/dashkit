import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

async function saveShot(
  page: { screenshot: (options: { path: string; fullPage?: boolean }) => Promise<unknown> },
  name: string
) {
  const dir = app.makePath('tmp/screenshots')
  await mkdir(dir, { recursive: true })
  await page.screenshot({ path: join(dir, name), fullPage: true })
}

test.group('Dashkit table grouping (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('group by status, with None last, then sort inside the groups', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const rows = [
      { title: 'Bravo', status: 'draft' as const },
      { title: 'Alpha', status: 'draft' as const },
      { title: 'Delta', status: 'published' as const },
      { title: 'Charlie', status: 'published' as const },
      { title: 'Orphan', status: null },
    ]
    for (const row of rows) {
      await Post.create({
        title: row.title,
        body: null,
        status: row.status,
        publishedAt: null,
        visibility: 'public',
      })
    }

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts?group=status&filter[visibility]=')
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('row', { name: 'Group draft' }).waitFor()
    const titles = page.getByRole('row', { name: /^Group / })
    assert.deepEqual(await titles.allTextContents(), ['draft', 'published', 'None'])

    const before = await page.locator('table').innerText()
    assert.isBelow(before.indexOf('Bravo'), before.indexOf('Alpha'))
    assert.isBelow(before.indexOf('Alpha'), before.indexOf('Delta'))
    assert.isBelow(before.lastIndexOf('None'), before.length)
    assert.isAbove(before.indexOf('Orphan'), before.indexOf('Charlie'))
    await saveShot(page, 'posts-grouped-by-status.png')

    await page.getByRole('button', { name: 'Title', exact: true }).click()
    await page.waitForURL(/sort=title/)
    await page.getByRole('row', { name: 'Group None' }).waitFor()

    const after = await page.locator('table').innerText()
    assert.isBelow(after.indexOf('Alpha'), after.indexOf('Bravo'))
    assert.isBelow(after.indexOf('Bravo'), after.indexOf('Charlie'))
    assert.isBelow(after.indexOf('Charlie'), after.indexOf('Delta'))
    assert.isAbove(after.indexOf('Orphan'), after.indexOf('Delta'))
    assert.deepEqual(await titles.allTextContents(), ['draft', 'published', 'None'])
    await saveShot(page, 'posts-grouped-sorted-by-title.png')
  })
})
