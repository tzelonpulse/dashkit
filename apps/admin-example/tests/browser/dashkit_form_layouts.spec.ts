import { mkdir } from 'node:fs/promises'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

const SHOTS = '/opt/cursor/artifacts'

async function shot(
  page: { screenshot: (options: { path: string; fullPage?: boolean }) => Promise<unknown> },
  name: string
) {
  await mkdir(SHOTS, { recursive: true })
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
}

async function admin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

test.group('Dashkit form layouts (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('a hidden tab shows an error dot when the active tab also has an error', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const user = await admin()
    const post = await Post.create({
      title: 'Hello',
      body: 'World',
      status: 'draft',
      publishedAt: null,
    })
    await browserContext.loginAs(user)
    const page = await visit(`/admin/posts/${post.id}/edit`)

    await page.getByRole('tab', { name: 'Settings' }).click()
    // The textarea's maxlength hint blocks typing past 50. Set the value
    // directly so the server, which is the authority, can reject it.
    await page.locator('#body').evaluate((element) => {
      const field = element as { dispatchEvent: (event: Event) => void }
      const prototype = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')
      prototype?.set?.call(field, 'x'.repeat(51))
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await page.getByRole('tab', { name: 'Content' }).click()
    await page.locator('#title').fill('')
    await page.getByRole('button', { name: 'Save' }).click()
    await page.locator('#title[aria-invalid="true"]').waitFor()

    assert.equal(
      await page.getByRole('tab', { name: /Content/ }).getAttribute('aria-selected'),
      'true'
    )
    assert.equal(
      await page.getByRole('tab', { name: /Settings/ }).locator('[data-slot="tab-error"]').count(),
      1
    )
    assert.isFalse(await page.locator('#body').isVisible())
    await shot(page, 'tabs-error-dot')
  })

  test('submit from a tab with no errors opens the first tab that has one', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const user = await admin()
    const post = await Post.create({
      title: 'Hello',
      body: 'World',
      status: 'draft',
      publishedAt: null,
    })
    await browserContext.loginAs(user)
    const page = await visit(`/admin/posts/${post.id}/edit`)

    await page.locator('#title').fill('')
    await page.getByRole('tab', { name: 'Settings' }).click()
    await page.getByRole('button', { name: 'Save' }).click()
    await page.locator('#title[aria-invalid="true"]').waitFor()

    assert.equal(
      await page.getByRole('tab', { name: /Content/ }).getAttribute('aria-selected'),
      'true'
    )
    assert.isTrue(await page.locator('#title').isVisible())
  })

  test('a reactive field on Settings leaves that tab active', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const user = await admin()
    const post = await Post.create({
      title: 'Reactive',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })
    await browserContext.loginAs(user)
    const page = await visit(`/admin/posts/${post.id}/edit`)

    await page.getByRole('tab', { name: 'Settings' }).click()
    const reload = page.waitForResponse(
      (response) => response.url().includes(`/admin/posts/${post.id}/edit`) && response.ok()
    )
    await page.getByRole('radio', { name: 'Members only' }).click()
    await reload

    assert.equal(
      await page.getByRole('tab', { name: 'Settings' }).getAttribute('aria-selected'),
      'true'
    )
    assert.isTrue(await page.getByRole('radio', { name: 'Members only' }).isChecked())
    await page.locator('[data-slot="fieldset"]').scrollIntoViewIfNeeded()
    await shot(page, 'fieldset')
  })

  test('the content grid is one column on a phone and two on a desktop', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const user = await admin()
    const post = await Post.create({
      title: 'Grid',
      body: null,
      status: 'draft',
      publishedAt: null,
    })
    await browserContext.loginAs(user)
    const page = await visit(`/admin/posts/${post.id}/edit`)
    const grid = page.locator('[data-slot="grid"]').first()

    await page.setViewportSize({ width: 390, height: 844 })
    await page.locator('#title').waitFor()
    const mobileTracks = await grid.evaluate((element) => {
      const view = globalThis as unknown as {
        getComputedStyle: (node: unknown) => { gridTemplateColumns: string }
      }
      return view.getComputedStyle(element).gridTemplateColumns.split(' ').filter(Boolean).length
    })
    assert.equal(mobileTracks, 1)
    await shot(page, 'grid-mobile')

    await page.setViewportSize({ width: 1280, height: 900 })
    const desktopTracks = await grid.evaluate((element) => {
      const view = globalThis as unknown as {
        getComputedStyle: (node: unknown) => { gridTemplateColumns: string }
      }
      return view.getComputedStyle(element).gridTemplateColumns.split(' ').filter(Boolean).length
    })
    const titleSpan = await page.locator('#title').evaluate((element) => {
      const parent = (element as { parentElement: unknown }).parentElement
      const view = globalThis as unknown as {
        getComputedStyle: (node: unknown) => { gridColumn: string }
      }
      return view.getComputedStyle(parent).gridColumn
    })
    assert.equal(desktopTracks, 2)
    assert.include(titleSpan, 'span 2')
    await shot(page, 'grid-desktop')
  })

  test('the view page renders the same tabs and fieldset', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const user = await admin()
    const post = await Post.create({
      title: 'Viewable post',
      body: 'Settings copy',
      status: 'published',
      publishedAt: null,
      visibility: 'public',
    })
    await browserContext.loginAs(user)
    const page = await visit(`/admin/posts/${post.id}`)

    await page.getByRole('tab', { name: 'Content' }).waitFor()
    await page.getByText('Viewable post', { exact: true }).waitFor()
    const infolist = page.locator('[data-slot="infolist"]')
    assert.equal(await infolist.locator('input, textarea').count(), 0)
    await shot(page, 'view-page')

    await page.getByRole('tab', { name: 'Settings' }).click()
    await page.getByText('Details', { exact: true }).waitFor()
    await page.getByText('Settings copy', { exact: true }).waitFor()
  })
})
