import { copyFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { DateTime } from 'luxon'
import { column, defineResource } from '@tzelonpulse/dashkit'
import dashkit from '@tzelonpulse/dashkit/services/main'
import Comment from '#models/comment'
import Post from '#models/post'
import User from '#models/user'

const FIXTURE = new URL('../fixtures/pixel.png', import.meta.url).pathname

async function saveShot(
  page: { screenshot: (options: { path: string; fullPage?: boolean }) => Promise<unknown> },
  name: string
) {
  const dir = app.makePath('tmp/screenshots')
  await mkdir(dir, { recursive: true })
  await page.screenshot({ path: join(dir, name), fullPage: true })
}

test.group('Dashkit table column types (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('posts render boolean, colored badge, icon, image, and Lucid money', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const key = 'posts/pixel.png'
    const destination = join(app.makePath('storage/uploads'), key)
    await mkdir(join(app.makePath('storage/uploads'), 'posts'), { recursive: true })
    await copyFile(FIXTURE, destination)

    await Post.create({
      title: 'Featured essay',
      body: null,
      status: 'published',
      publishedAt: DateTime.fromISO('2026-03-15T15:04:00.000Z'),
      featured: true,
      visibility: 'public',
      coverImage: key,
      price: '1234.50',
    })
    await Post.create({
      title: 'Plain note',
      body: null,
      status: 'draft',
      publishedAt: null,
      featured: false,
      visibility: 'private',
      coverImage: null,
      price: null,
    })

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts?filter[visibility]=')
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.getByRole('columnheader', { name: 'Published at' }).waitFor()
    await page.getByRole('cell', { name: 'Featured essay', exact: true }).waitFor()

    const featured = page.getByRole('row', { name: /Featured essay/ })
    await featured.getByRole('img', { name: 'Yes' }).locator('svg').waitFor()
    const visibility = featured.getByRole('img', { name: 'public' })
    await visibility.locator('svg').waitFor()
    assert.include((await visibility.getAttribute('class')) ?? '', 'text-success')
    await featured.getByText('$1,234.50', { exact: true }).waitFor()

    const cover = featured.getByRole('img', { name: 'Cover' })
    assert.equal(await cover.getAttribute('alt'), 'Cover')
    assert.match((await cover.getAttribute('src')) ?? '', /\/admin\/files\/posts\/pixel\.png$/)
    assert.equal(await cover.getAttribute('width'), '40')
    assert.include((await cover.getAttribute('class')) ?? '', 'rounded-full')

    const published = featured.locator('[data-slot="badge"]').filter({ hasText: 'published' })
    assert.match(
      (await published.getAttribute('style')) ?? '',
      /background-color:\s*(#16a34a|rgb\(22,\s*163,\s*74\))/i
    )

    const plain = page.getByRole('row', { name: /Plain note/ })
    await plain.getByRole('img', { name: 'No' }).locator('svg').waitFor()
    await plain.getByRole('img', { name: 'private' }).locator('svg').waitFor()
    assert.equal(await plain.getByRole('img', { name: 'Cover' }).count(), 0)
    await plain.getByText('—').first().waitFor()

    // gray maps onto the secondary badge, the look unmapped badges already had
    const draft = plain.locator('[data-slot="badge"]').filter({ hasText: 'draft' })
    assert.equal(await draft.getAttribute('data-variant'), 'secondary')
    const draftClass = (await draft.getAttribute('class')) ?? ''
    assert.include(draftClass, 'bg-secondary')
    assert.notInclude(draftClass, 'bg-primary')

    await saveShot(page, 'posts-columns.png')
  })

  test('products render ApiSource money and an unchanged category badge', async ({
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
    await page.setViewportSize({ width: 1280, height: 900 })

    const keyboard = page.getByRole('row', { name: /Keyboard/ })
    await keyboard.getByText('$1,234.50', { exact: true }).waitFor()
    await keyboard.getByText('1,234', { exact: true }).waitFor()

    const category = keyboard.locator('[data-slot="badge"]').filter({ hasText: 'electronics' })
    assert.equal(await category.getAttribute('data-variant'), 'secondary')
    const categoryClass = (await category.getAttribute('class')) ?? ''
    assert.include(categoryClass, 'bg-secondary')
    assert.notInclude(categoryClass, 'bg-primary')

    await saveShot(page, 'products-columns.png')
  })

  test('a badge with no color map still uses the secondary variant', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const post = await Post.create({
      title: 'Host',
      body: null,
      status: 'draft',
      publishedAt: null,
    })
    await Comment.create({
      authorName: 'A',
      body: 'pending!',
      status: 'pending',
      postId: post.id,
    })

    await browserContext.loginAs(admin)
    const page = await visit('/admin/comments')
    const pending = page.locator('[data-slot="badge"]').filter({ hasText: 'pending' })
    await pending.waitFor()
    assert.equal(await pending.getAttribute('data-variant'), 'secondary')
    const className = (await pending.getAttribute('class')) ?? ''
    assert.include(className, 'bg-secondary')
    assert.notInclude(className, 'bg-primary')
  })

  test('a plain boolean column stays icon-only and leaves null empty', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const rows = [
      { id: 1, name: 'On', flag: true },
      { id: 2, name: 'Off', flag: false },
      { id: 3, name: 'Blank', flag: null },
    ]
    dashkit.register([
      defineResource({
        name: 'plain-flags',
        nav: { hidden: true },
        source: {
          async list(params) {
            return { rows, total: rows.length, page: params.page, perPage: params.perPage }
          },
          async find() {
            return null
          },
          async create() {
            throw new Error('unused')
          },
          async update() {
            throw new Error('unused')
          },
          async delete() {},
        },
        transformer: (row) => ({ name: row.name, flag: row.flag }),
        validator: vine.object({}),
        form: () => [],
        table: () => [column('name'), column('flag').boolean()],
      }),
    ])

    const admin = await User.create({
      fullName: 'Admin',
      email: 'flags@example.com',
      password: 'secret-password',
    })
    await browserContext.loginAs(admin)
    const page = await visit('/admin/plain-flags')

    const on = page.getByRole('row', { name: /On/ })
    const yes = on.getByRole('img', { name: 'Yes' })
    await yes.locator('svg').waitFor()
    assert.equal((await yes.innerText()).trim(), '')

    const off = page.getByRole('row', { name: /Off/ })
    const no = off.getByRole('img', { name: 'No' })
    await no.locator('svg').waitFor()
    assert.equal((await no.innerText()).trim(), '')

    const blank = page.getByRole('row', { name: /Blank/ })
    await blank.getByText('—', { exact: true }).waitFor()
    assert.equal(await blank.getByRole('img', { name: 'Unknown' }).count(), 0)
    assert.equal(await blank.getByText('Unknown').count(), 0)
  })
})
