import { mkdir } from 'node:fs/promises'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit table filters (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('a single select narrows the table and All clears it', async ({ visit, browserContext }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await Post.createMany([
      {
        title: 'News post',
        body: null,
        status: 'draft',
        publishedAt: null,
        visibility: 'public',
        tags: ['news'],
      },
      {
        title: 'Tips post',
        body: null,
        status: 'published',
        publishedAt: null,
        visibility: 'public',
        tags: ['tips'],
      },
    ])

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    await page.getByRole('cell', { name: 'Tips post' }).waitFor()

    await page.getByRole('combobox').filter({ hasText: 'Tag' }).click()
    await page.getByRole('option', { name: 'News', exact: true }).click()
    await page.waitForURL(/filter(%5B|\[)tag(%5D|\])=news/)
    await page.getByRole('cell', { name: 'Tips post' }).waitFor({ state: 'detached' })
    await page.getByRole('cell', { name: 'News post' }).waitFor()

    await page.getByRole('combobox').filter({ hasText: 'Tag' }).click()
    await page.getByRole('option', { name: 'All', exact: true }).click()
    await page.getByRole('cell', { name: 'Tips post' }).waitFor()
  })

  test('two statuses show one chip; removing it and Reset update the URL', async ({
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
      {
        title: 'Draft one',
        body: null,
        status: 'draft',
        publishedAt: null,
        visibility: 'public',
        featured: false,
      },
      {
        title: 'Draft two',
        body: null,
        status: 'draft',
        publishedAt: null,
        visibility: 'public',
        featured: true,
      },
      {
        title: 'Published one',
        body: null,
        status: 'published',
        publishedAt: null,
        visibility: 'public',
        featured: false,
      },
      {
        title: 'Private note',
        body: null,
        status: 'draft',
        publishedAt: null,
        visibility: 'private',
        featured: false,
      },
    ])

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    await page.getByRole('cell', { name: 'Published one' }).waitFor()
    await page.getByRole('button', { name: 'Remove Visibility: Public filter' }).waitFor()
    assert.equal(await page.getByRole('cell', { name: 'Private note' }).count(), 0)

    await page.getByRole('button', { name: /^Status:/ }).click()
    await page.getByRole('checkbox', { name: 'Draft' }).click()
    await page.waitForURL(/draft/)
    await page.getByRole('cell', { name: 'Published one' }).waitFor({ state: 'detached' })

    // The visit keeps the menu open, so the next status is still on screen.
    await page.getByRole('checkbox', { name: 'Published' }).click()
    await page.waitForURL(/published/)
    await page.getByRole('cell', { name: 'Published one' }).waitFor()
    await page.getByRole('cell', { name: 'Draft one' }).waitFor()

    const statusChip = page.getByRole('button', { name: 'Remove Status: Draft, Published filter' })
    await statusChip.waitFor()
    await page.getByRole('button', { name: 'Remove Visibility: Public filter' }).waitFor()

    await mkdir('/opt/cursor/artifacts', { recursive: true })
    await page.screenshot({
      path: '/opt/cursor/artifacts/filters-two-statuses.png',
      fullPage: true,
    })

    await statusChip.click()
    await page.waitForURL(
      (url) => !url.search.includes('draft') && !url.search.includes('published')
    )
    await page.getByRole('cell', { name: 'Published one' }).waitFor()
    assert.equal(
      await page.getByRole('button', { name: 'Remove Status: Draft, Published filter' }).count(),
      0
    )

    await page.getByRole('combobox').filter({ hasText: 'Featured' }).click()
    await page.getByRole('option', { name: 'Featured', exact: true }).click()
    await page.waitForURL(/featured/)
    await page.getByRole('cell', { name: 'Draft one' }).waitFor({ state: 'detached' })
    await page.getByRole('cell', { name: 'Draft two' }).waitFor()

    await page.getByRole('button', { name: 'Reset filters' }).click()
    await page.waitForURL((url) => !url.search.includes('filter'))
    await page.getByRole('cell', { name: 'Published one' }).waitFor()
    await page.getByRole('cell', { name: 'Draft one' }).waitFor()
    await page.getByRole('button', { name: 'Remove Visibility: Public filter' }).waitFor()
    assert.equal(await page.getByRole('cell', { name: 'Private note' }).count(), 0)

    await page.getByRole('button', { name: 'Remove Visibility: Public filter' }).click()
    await page.waitForURL(/filter(%5B|\[)visibility(%5D|\])=(&|$)/)
    await page.getByRole('cell', { name: 'Private note' }).waitFor()

    await page.screenshot({
      path: '/opt/cursor/artifacts/filters-default-cleared.png',
      fullPage: true,
    })
  })

  test('a non-removable chip has no remove control and survives Reset', async ({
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
      title: 'Visible post',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    await page.getByText('All posts', { exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Remove All posts filter' }).count(), 0)

    await page.getByRole('button', { name: /^Status:/ }).click()
    await page.getByRole('checkbox', { name: 'Draft' }).click()
    await page.waitForURL(/draft/)

    await page.getByRole('button', { name: 'Reset filters' }).click()
    await page.waitForURL((url) => !url.search.includes('filter'))
    await page.getByText('All posts', { exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Remove All posts filter' }).count(), 0)
    await page.getByRole('button', { name: 'Remove Visibility: Public filter' }).waitFor()
  })
})
