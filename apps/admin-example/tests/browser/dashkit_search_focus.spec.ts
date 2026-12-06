import { test } from '@japa/runner'
import type { Assert } from '@japa/assert'
import testUtils from '@adonisjs/core/services/test_utils'
import type { Page } from 'playwright'
import Post from '#models/post'
import User from '#models/user'

/**
 * The search box is one input. A list refetch must not swap it out: the
 * same node stays focused, and a keystroke after the response is part of
 * the value. `keyboard.press` does not click, so a remount fails this.
 */
async function typeAcrossRefetch(page: Page, assert: Assert) {
  const search = page.getByPlaceholder('Search…')
  await search.click()
  await search.evaluate((node) => {
    const view = globalThis as unknown as { __dashkitSearch?: unknown }
    view.__dashkitSearch = node
  })

  await page.keyboard.press('a')
  await page.waitForURL((url) => url.searchParams.get('q') === 'a')
  await assertSearch(page, assert, 'a', 1)

  await page.keyboard.press('b')
  await assertSearch(page, assert, 'ab', 2)
  await page.waitForURL((url) => url.searchParams.get('q') === 'ab')
  await assertSearch(page, assert, 'ab', 2)

  await search.evaluate((node) => {
    const input = node as { setSelectionRange(start: number, end: number): void }
    input.setSelectionRange(1, 1)
  })
  await page.keyboard.press('c')
  await assertSearch(page, assert, 'acb', 2)
  await page.waitForURL((url) => url.searchParams.get('q') === 'acb')
  await assertSearch(page, assert, 'acb', 2)
}

async function assertSearch(page: Page, assert: Assert, value: string, caret: number) {
  const search = page.getByPlaceholder('Search…')
  assert.equal(await search.inputValue(), value)
  assert.equal(
    await search.evaluate((node) => (node as { selectionStart: number | null }).selectionStart),
    caret
  )
  const focused = await page.evaluate(() => {
    const view = globalThis as unknown as {
      document: { activeElement: unknown }
      __dashkitSearch?: unknown
    }
    return view.__dashkitSearch != null && view.__dashkitSearch === view.document.activeElement
  })
  assert.isTrue(focused)
}

test.group('Dashkit table search focus (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('typing a then b across a refetch keeps focus, value, and caret', async ({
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
        title: 'Alpha note',
        body: null,
        status: 'draft',
        publishedAt: null,
        visibility: 'public',
      },
      {
        title: 'Zebra note',
        body: null,
        status: 'draft',
        publishedAt: null,
        visibility: 'public',
      },
    ])

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    await page.getByRole('cell', { name: 'Alpha note' }).waitFor()
    await typeAcrossRefetch(page, assert)
  })

  test('a sort visit keeps the search input mounted', async ({ visit, browserContext, assert }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await Post.create({
      title: 'Alpha note',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    await page.getByRole('cell', { name: 'Alpha note' }).waitFor()
    const search = page.getByPlaceholder('Search…')
    await search.evaluate((node) => {
      const view = globalThis as unknown as { __dashkitSearch?: unknown }
      view.__dashkitSearch = node
    })
    await page.getByRole('button', { name: 'Title', exact: true }).click()
    await page.waitForURL((url) => url.searchParams.get('sort') === 'title')
    assert.isTrue(
      await page.evaluate(() => {
        const view = globalThis as unknown as {
          document: { querySelector(selector: string): unknown }
          __dashkitSearch?: unknown
        }
        const current = view.document.querySelector('input[placeholder="Search…"]')
        return view.__dashkitSearch != null && view.__dashkitSearch === current
      })
    )
  })

  test('an ApiSource list keeps the search input focused across a refetch', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await browserContext.loginAs(admin)
    const page = await visit('/admin/products')
    await page.getByRole('cell', { name: 'Keyboard' }).waitFor()
    await typeAcrossRefetch(page, assert)
  })
})
