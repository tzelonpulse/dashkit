import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import type { Page } from 'playwright'
import Post from '#models/post'
import User from '#models/user'

type Paint = {
  primary: string
  sidebar: string
  border: string
  radius: string
}

interface ThemeEl {
  querySelector(selector: string): ThemeEl | null
}

interface ThemeStyle {
  backgroundColor: string
  borderTopColor: string
  borderTopLeftRadius: string
  color: string
}

declare const document: {
  documentElement: {
    classList: { contains(token: string): boolean }
    getAttribute(name: string): string | null
  }
  querySelector(selector: string): ThemeEl | null
  querySelectorAll(selector: string): ThemeEl[]
  createElement(tag: string): { className: string; textContent: string }
  body: { appendChild(node: unknown): void }
}

declare function getComputedStyle(element: object): ThemeStyle

async function shot(page: Page, name: string) {
  const paths = [app.makePath(`tmp/screenshots/${name}.png`)]
  try {
    await mkdir('/opt/cursor/artifacts', { recursive: true })
    paths.push(`/opt/cursor/artifacts/${name}.png`)
  } catch {
    // A CI runner may not be able to create that directory.
  }
  for (const path of paths) {
    await mkdir(dirname(path), { recursive: true })
    await page.screenshot({ path, fullPage: true })
  }
}

async function readPaint(page: Page): Promise<Paint> {
  return page.evaluate(() => {
    const button = document.querySelector('[data-slot="header"] a')
    const sidebar = document.querySelector('[data-slot="sidebar"]')
    const frames = [...document.querySelectorAll('[data-slot="content"] .rounded-md.border')]
    const frame = frames.find((element) => element.querySelector('table, [data-slot="empty-state"]')) ?? null
    const style = (element: ThemeEl | null) => (element ? getComputedStyle(element) : null)
    return {
      primary: style(button)?.backgroundColor ?? '',
      sidebar: style(sidebar)?.backgroundColor ?? '',
      border: style(frame)?.borderTopColor ?? '',
      radius: style(frame)?.borderTopLeftRadius ?? '',
    }
  })
}

async function choose(page: Page, theme: string, dark: boolean) {
  await page.addStyleTag({
    content: '*, *::before, *::after { transition: none !important; animation: none !important }',
  })
  await page.getByLabel('Theme').selectOption(theme)
  const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  if (isDark !== dark) {
    const name = dark ? 'Switch to dark mode' : 'Switch to light mode'
    await page.getByRole('button', { name }).click()
  }
}

test.group('Dashkit theming (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('the admin shell exposes the public slots', async ({ visit, browserContext, assert }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    await page.locator('[data-slot="shell"]').waitFor()

    for (const slot of ['shell', 'sidebar', 'brand', 'nav', 'header', 'content']) {
      assert.equal(await page.locator(`[data-slot="${slot}"]`).count(), 1)
    }
    assert.equal(await page.locator('[data-slot="shell"]').getAttribute('data-dashkit'), '')
    const tag = await page
      .locator('[data-slot="header"]')
      .evaluate((element) => (element as { tagName: string }).tagName)
    assert.equal(tag, 'DIV')
  })

  test('a portaled menu uses the dashkit border', async ({ visit, browserContext, assert }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    await page.getByRole('button', { name: 'Columns' }).click()
    const menu = page.locator('[data-slot="dropdown-menu-content"]')
    await menu.waitFor()
    assert.equal(await menu.getAttribute('data-dashkit'), '')
    const colors = await menu.evaluate((element) => {
      const style = getComputedStyle(element)
      return { border: style.borderTopColor, text: style.color }
    })
    assert.notEqual(colors.border, colors.text)
    assert.notEqual(colors.border, 'rgba(0, 0, 0, 0)')
  })

  test('each theme changes the button, sidebar, border, and radius in light and dark', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await Post.create({ title: 'Theme sample', body: null, status: 'draft', publishedAt: null })
    await browserContext.loginAs(admin)

    const page = await visit('/admin/posts')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.evaluate(() => {
      localStorage.removeItem('dashkit-theme')
      localStorage.removeItem('dashkit-mode')
    })
    await page.reload()
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.locator('[data-slot="header"]').getByRole('link', { name: 'New' }).waitFor()

    const paints = new Map<string, Paint>()
    for (const theme of ['default', 'warm', 'cool'] as const) {
      for (const dark of [false, true]) {
        await choose(page, theme, dark)
        const key = `${theme}-${dark ? 'dark' : 'light'}`
        paints.set(key, await readPaint(page))
        await shot(page, `theme-${key}`)
      }
    }

    const base = paints.get('default-light')!
    for (const theme of ['warm', 'cool'] as const) {
      const paint = paints.get(`${theme}-light`)!
      assert.notEqual(paint.primary, base.primary, `${theme} primary`)
      assert.notEqual(paint.sidebar, base.sidebar, `${theme} sidebar`)
      assert.notEqual(paint.border, base.border, `${theme} border`)
      assert.notEqual(paint.radius, base.radius, `${theme} radius`)
    }
    assert.notEqual(paints.get('warm-light')!.primary, paints.get('cool-light')!.primary)
    assert.notEqual(paints.get('warm-light')!.radius, paints.get('cool-light')!.radius)

    for (const theme of ['default', 'warm', 'cool'] as const) {
      const light = paints.get(`${theme}-light`)!
      const dark = paints.get(`${theme}-dark`)!
      assert.notEqual(dark.primary, light.primary, `${theme} dark primary`)
      assert.notEqual(dark.sidebar, light.sidebar, `${theme} dark sidebar`)
      assert.notEqual(dark.border, light.border, `${theme} dark border`)
    }
  })

  test('the choice survives a reload and is applied before the page finishes loading', async ({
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
    const page = await visit('/admin/posts')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.getByLabel('Theme').selectOption('warm')
    await page.getByRole('button', { name: 'Switch to dark mode' }).click()

    await page.reload({ waitUntil: 'domcontentloaded' })
    const applied = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      dark: document.documentElement.classList.contains('dark'),
    }))
    assert.deepEqual(applied, { theme: 'warm', dark: true })
  })

  test('an unknown stored theme is ignored', async ({ visit, browserContext, assert }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    await page.evaluate(() => localStorage.setItem('dashkit-theme', 'nope'))
    await page.reload({ waitUntil: 'domcontentloaded' })
    assert.equal(
      await page.evaluate(() => document.documentElement.getAttribute('data-theme')),
      null
    )
  })

  test('with nothing stored, dark follows the system and a stored light mode wins', async ({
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
    const page = await visit('/admin/posts')
    await page.evaluate(() => {
      localStorage.removeItem('dashkit-theme')
      localStorage.removeItem('dashkit-mode')
    })
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.reload({ waitUntil: 'domcontentloaded' })
    assert.isTrue(await page.evaluate(() => document.documentElement.classList.contains('dark')))

    await page.evaluate(() => localStorage.setItem('dashkit-mode', 'light'))
    await page.reload({ waitUntil: 'domcontentloaded' })
    assert.isFalse(await page.evaluate(() => document.documentElement.classList.contains('dark')))
  })

  test('marketing and auth styles stay put when the theme changes', async ({ visit, assert }) => {
    const page = await visit('/')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.evaluate(() => {
      localStorage.setItem('dashkit-theme', 'default')
      localStorage.setItem('dashkit-mode', 'light')
    })
    await page.reload()
    await page.locator('.hero h1').waitFor()
    assert.equal(await page.locator('[data-dashkit]').count(), 0)

    await page.evaluate(() => {
      const alert = document.createElement('div')
      alert.className = 'alert'
      alert.textContent = 'Saved'
      document.body.appendChild(alert)
    })

    const before = await page.evaluate(() => ({
      hero: getComputedStyle(document.querySelector('.hero h1')!).color,
      alert: getComputedStyle(document.querySelector('.alert')!).borderTopColor,
    }))

    await page.getByLabel('Theme').selectOption('warm')
    const after = await page.evaluate(() => ({
      hero: getComputedStyle(document.querySelector('.hero h1')!).color,
      alert: getComputedStyle(document.querySelector('.alert')!).borderTopColor,
    }))
    assert.deepEqual(after, before)

    const login = await visit('/login')
    await login.locator('.form-container input').first().waitFor()
    const inputBefore = await login.evaluate(
      () => getComputedStyle(document.querySelector('.form-container input')!).borderTopColor
    )
    await login.getByLabel('Theme').selectOption('warm')
    const inputAfter = await login.evaluate(
      () => getComputedStyle(document.querySelector('.form-container input')!).borderTopColor
    )
    assert.equal(inputAfter, inputBefore)
  })
})
