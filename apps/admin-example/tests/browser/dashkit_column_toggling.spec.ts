import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

async function saveShot(
  page: { screenshot: (options: { path: string; fullPage?: boolean }) => Promise<unknown> },
  name: string,
  fullPage = true
) {
  const dir = app.makePath('tmp/screenshots')
  await mkdir(dir, { recursive: true })
  await page.screenshot({ path: join(dir, name), fullPage })
}

test.group('Dashkit column toggling (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('a hidden column stays hidden after reload, and a hidden-by-default column can be shown', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await Post.create({
      title: 'Featured essay',
      body: null,
      status: 'published',
      publishedAt: null,
      featured: true,
      visibility: 'public',
      price: '1234.50',
      internalRef: 'crm-27',
    })

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('columnheader', { name: 'Title', exact: true }).waitFor()
    assert.equal(await page.getByRole('columnheader', { name: 'Internal ref' }).count(), 0)
    await page.getByRole('columnheader', { name: 'Price' }).waitFor()
    await page.getByRole('columnheader', { name: 'Actions' }).waitFor()

    await page.getByRole('button', { name: 'Columns' }).click()
    const menu = page.getByRole('menu')
    await menu.getByRole('menuitemcheckbox', { name: 'Price' }).waitFor()
    await menu.getByRole('menuitemcheckbox', { name: 'Internal ref' }).waitFor()
    assert.equal(await menu.getByRole('menuitemcheckbox', { name: 'Title' }).count(), 0)
    assert.equal(await menu.getByRole('menuitemcheckbox', { name: 'Actions' }).count(), 0)
    await saveShot(page, 'column-picker.png', false)

    // The menu is modal, so the table is aria-hidden until it closes.
    await menu.getByRole('menuitemcheckbox', { name: 'Internal ref' }).click()
    await menu.getByRole('menuitemcheckbox', { name: 'Price' }).click()
    await page.keyboard.press('Escape')
    await page.getByRole('columnheader', { name: 'Internal ref' }).waitFor()
    await page.getByRole('cell', { name: 'crm-27', exact: true }).waitFor()
    assert.equal(await page.getByRole('columnheader', { name: 'Price' }).count(), 0)

    await page.reload()
    await page.getByRole('columnheader', { name: 'Title', exact: true }).waitFor()
    await page.getByRole('columnheader', { name: 'Internal ref' }).waitFor()
    assert.equal(await page.getByRole('columnheader', { name: 'Price' }).count(), 0)
    await page.getByRole('cell', { name: 'crm-27', exact: true }).waitFor()
    await saveShot(page, 'column-hidden.png')
  })
})