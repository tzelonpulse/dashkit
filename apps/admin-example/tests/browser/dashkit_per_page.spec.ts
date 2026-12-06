import { mkdir } from 'node:fs/promises'
import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import testUtils from '@adonisjs/core/services/test_utils'
import { column, defineResource, LucidSource, sum } from '@tzelonpulse/dashkit'
import dashkit from '@tzelonpulse/dashkit/services/main'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit per-page selector (browser)', (group) => {
  group.setup(async () => {
    await testUtils.db().migrate()
    if (dashkit.has('page-size-ui')) return
    dashkit.register([
      defineResource({
        name: 'page-size-ui',
        nav: { hidden: true },
        source: new LucidSource(Post, { searchable: ['title'] }),
        perPageOptions: [5, 10, 25],
        defaultPerPage: 10,
        transformer: (post) => ({ title: post.title, price: post.price }),
        validator: vine.object({ title: vine.string() }),
        form: () => [],
        table: () => [column('title').sortable(), column('price').money('USD').summarize([sum()])],
        filters: (filter) => [
          filter.select('status').multiple().options([
            { value: 'draft', label: 'Draft' },
            { value: 'published', label: 'Published' },
          ]),
        ],
      }),
    ])
  })
  group.each.setup(() => testUtils.db().truncate())

  test('picking a page size updates the rows and stays in the URL', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await Post.createMany(
      Array.from({ length: 12 }, (_, index) => ({
        title: `Sized ${String(index + 1).padStart(2, '0')}`,
        body: null,
        status: 'draft' as const,
        publishedAt: null,
        visibility: 'public' as const,
        price: '2.00',
      }))
    )
    await browserContext.loginAs(admin)

    const page = await visit('/admin/page-size-ui')
    await page.setViewportSize({ width: 1280, height: 800 })
    const rows = page.locator('tbody').getByRole('row')
    await page.getByRole('combobox', { name: 'Rows per page' }).waitFor()
    assert.equal(await rows.count(), 10)
    const summary = page.getByRole('row').filter({ hasText: 'Sum' })
    await summary.getByText('$24.00').waitFor()

    await mkdir('/opt/cursor/artifacts', { recursive: true })
    await page.screenshot({ path: '/opt/cursor/artifacts/per-page-select.png', fullPage: true })

    const perPage = page.getByRole('combobox', { name: 'Rows per page' })
    await perPage.evaluate((node) => {
      const view = globalThis as unknown as { __dashkitPerPage?: unknown }
      view.__dashkitPerPage = node
    })
    await perPage.click()
    const five = page.getByRole('option', { name: '5', exact: true })
    await five.waitFor()
    await page.screenshot({ path: '/opt/cursor/artifacts/per-page-select-open.png' })
    await five.click()

    await page.waitForURL((url) => url.search.includes('perPage=5') && url.search.includes('page=1'))
    assert.equal(await rows.count(), 5)
    assert.isTrue(
      await page.evaluate(() => {
        const view = globalThis as unknown as { __dashkitPerPage?: { isConnected: boolean } }
        return view.__dashkitPerPage?.isConnected === true
      })
    )
    await summary.getByText('$24.00').waitFor()

    await page.goBack()
    await page.waitForURL((url) => !url.search.includes('perPage=5'))
    await rows.nth(9).waitFor()
    assert.equal(await rows.count(), 10)

    await page.goForward()
    await page.waitForURL((url) => url.search.includes('perPage=5') && url.search.includes('page=1'))
    await rows.nth(4).waitFor()
    await rows.nth(5).waitFor({ state: 'detached' })
    assert.equal(await rows.count(), 5)

    await page.reload()
    await page.getByRole('cell', { name: 'Sized 01' }).waitFor()
    assert.equal(await rows.count(), 5)
    assert.include(page.url(), 'perPage=5')

    await page.getByRole('button', { name: 'Next' }).click()
    await page.waitForURL((url) => url.search.includes('perPage=5') && url.search.includes('page=2'))
    assert.equal(await rows.count(), 5)

    await page.getByRole('button', { name: 'Title' }).click()
    await page.waitForURL(
      (url) => url.search.includes('perPage=5') && url.search.includes('sort=title')
    )

    await page.getByPlaceholder('Search…').fill('Sized 0')
    await page.waitForURL((url) => url.search.includes('perPage=5') && url.search.includes('q='))

    await page.getByRole('button', { name: /^Status:/ }).click()
    await page.getByRole('checkbox', { name: 'Draft' }).click()
    await page.waitForURL((url) => url.search.includes('perPage=5') && url.search.includes('draft'))
  })

  test('a short list does not show the page-size selector', async ({ visit, browserContext, assert }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await Post.createMany(
      Array.from({ length: 3 }, (_, index) => ({
        title: `Short ${index + 1}`,
        body: null,
        status: 'draft' as const,
        publishedAt: null,
      }))
    )
    await browserContext.loginAs(admin)

    const page = await visit('/admin/page-size-ui')
    await page.getByRole('cell', { name: 'Short 1' }).waitFor()
    assert.equal(await page.getByRole('combobox', { name: 'Rows per page' }).count(), 0)
  })
})
