import { mkdir } from 'node:fs/promises'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit relation filters (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('search, labeled chips, No author, and Reset', async ({ visit, browserContext, assert }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const dana = await User.create({
      fullName: 'Dana Levi',
      email: 'dana@example.com',
      password: 'x',
    })
    const sam = await User.create({
      fullName: 'Sam Rivera',
      email: 'sam@example.com',
      password: 'x',
    })
    await Post.createMany([
      {
        title: 'Dana essay',
        body: null,
        status: 'draft',
        publishedAt: null,
        visibility: 'public',
        authorId: dana.id,
      },
      {
        title: 'Sam essay',
        body: null,
        status: 'published',
        publishedAt: null,
        visibility: 'public',
        authorId: sam.id,
      },
      {
        title: 'Unassigned',
        body: null,
        status: 'draft',
        publishedAt: null,
        visibility: 'public',
        authorId: null,
      },
    ])

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    await page.getByRole('cell', { name: 'Dana essay' }).waitFor()
    await page.getByRole('cell', { name: 'Unassigned' }).waitFor()

    await page.getByRole('button', { name: /^Author:/ }).click()
    const search = page.getByPlaceholder('Search author…')
    await search.waitFor()
    await search.fill('Sam')
    await page.getByRole('checkbox', { name: /Dana Levi/ }).waitFor({ state: 'detached' })
    const samOption = page.getByRole('checkbox', { name: /Sam Rivera/ })
    await samOption.waitFor()

    await mkdir('/opt/cursor/artifacts', { recursive: true })
    await page.screenshot({
      path: '/opt/cursor/artifacts/relation-filter-dropdown.png',
      fullPage: true,
    })

    await samOption.click()
    await page.waitForURL(new RegExp(String(sam.id)))
    await page.getByRole('cell', { name: 'Sam essay' }).waitFor()
    await page.getByRole('cell', { name: 'Dana essay' }).waitFor({ state: 'detached' })
    await page
      .getByRole('button', { name: 'Remove Author: Sam Rivera (sam@example.com) filter' })
      .waitFor()

    await page.getByRole('button', { name: /^Author:/ }).click()
    await page.getByRole('checkbox', { name: /Dana Levi/ }).click()
    await page.waitForURL(new RegExp(String(dana.id)))
    await page.getByRole('cell', { name: 'Dana essay' }).waitFor()
    await page.getByRole('cell', { name: 'Sam essay' }).waitFor()
    await page.getByRole('cell', { name: 'Unassigned' }).waitFor({ state: 'detached' })

    const both = page.getByRole('button', {
      name: 'Remove Author: Sam Rivera (sam@example.com), Dana Levi (dana@example.com) filter',
    })
    await both.waitFor()
    await page.screenshot({
      path: '/opt/cursor/artifacts/relation-filter-chips.png',
      fullPage: true,
    })

    await both.click()
    await page.waitForURL((url) => !url.search.includes('authorId') && !url.search.includes(String(sam.id)))
    await page.getByRole('cell', { name: 'Unassigned' }).waitFor()
    assert.equal(
      await page.getByRole('button', { name: /Remove Author:/ }).count(),
      0
    )

    await page.getByRole('button', { name: /^Author:/ }).click()
    await page.getByRole('checkbox', { name: 'No author' }).click()
    await page.waitForURL(/_none/)
    await page.getByRole('cell', { name: 'Unassigned' }).waitFor()
    await page.getByRole('cell', { name: 'Dana essay' }).waitFor({ state: 'detached' })
    await page.getByRole('button', { name: 'Remove Author: No author filter' }).waitFor()

    await page.getByRole('button', { name: 'Reset filters' }).click()
    await page.waitForURL((url) => !url.search.includes('filter'))
    await page.getByRole('cell', { name: 'Dana essay' }).waitFor()
    await page.getByRole('cell', { name: 'Sam essay' }).waitFor()
    await page.getByRole('cell', { name: 'Unassigned' }).waitFor()
    await page.getByRole('button', { name: 'Remove Visibility: Public filter' }).waitFor()
    assert.equal(await page.getByRole('button', { name: /Remove Author:/ }).count(), 0)
  })
})