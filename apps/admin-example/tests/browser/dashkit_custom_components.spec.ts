import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { column, defineResource } from '@tzelonpulse/dashkit'
import dashkit from '@tzelonpulse/dashkit/services/main'
import User from '#models/user'
import Vendor from '#models/vendor'

async function saveShot(
  page: { screenshot: (options: { path: string; fullPage?: boolean }) => Promise<unknown> },
  name: string
) {
  const dir = app.makePath('tmp/screenshots')
  await mkdir(dir, { recursive: true })
  await page.screenshot({ path: join(dir, name), fullPage: true })
}

test.group('Dashkit custom components (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('score icon, vendor cell, three-state boolean, and color swatch', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const acme = await Vendor.create({
      name: 'Acme',
      domain: 'acme.test',
      industry: 'Software',
      verified: null,
      brandColor: '#16a34a',
      riskProfileScore: 80,
      tenantScores: [{ tenantName: 'North', score: 80 }],
    })
    await Vendor.create({
      name: 'Globex',
      domain: 'globex.test',
      industry: 'Logistics',
      verified: true,
      brandColor: '#dc2626',
      riskProfileScore: 10,
      tenantScores: [],
    })
    await Vendor.create({
      name: 'Initech',
      domain: 'initech.test',
      industry: 'Finance',
      verified: false,
      brandColor: '#2563eb',
      riskProfileScore: 40,
      tenantScores: [],
    })

    await browserContext.loginAs(admin)
    const page = await visit('/admin/vendors')
    await page.setViewportSize({ width: 1440, height: 900 })

    const row = page.getByRole('row', { name: /Acme/ })
    await row.getByText('acme.test', { exact: true }).waitFor()
    const unknown = row.getByRole('img', { name: 'Unknown' })
    await unknown.waitFor()
    assert.include((await unknown.getAttribute('class')) ?? '', 'text-muted-foreground')
    const verified = page.getByRole('row', { name: /Globex/ }).getByRole('img', { name: 'Verified' })
    await verified.waitFor()
    assert.include((await verified.getAttribute('class')) ?? '', 'text-success')
    await row.getByRole('img', { name: '#16a34a' }).waitFor()
    await page.getByRole('row', { name: /Globex/ }).getByRole('img', { name: 'Verified' }).waitFor()
    await page.getByRole('row', { name: /Initech/ }).getByRole('img', { name: 'Unverified' }).waitFor()

    await row.getByRole('img', { name: 'Score 80' }).hover()
    await page.getByRole('tooltip').getByText('North: 80').waitFor()
    await saveShot(page, 'vendors-index.png')

    await row.getByRole('link', { name: 'View' }).click()
    await page.waitForURL(new RegExp(`/admin/vendors/${acme.id}$`))
    await page.getByText('North: 80').waitFor()
    await page.getByRole('img', { name: '#16a34a' }).waitFor()
    await saveShot(page, 'vendors-view.png')

    await page.getByRole('link', { name: 'Edit' }).click()
    await page.waitForURL(new RegExp(`/admin/vendors/${acme.id}/edit$`))
    await page.getByRole('radiogroup', { name: 'Brand color' }).waitFor()
    await page.getByRole('radio', { name: '#16a34a' }).waitFor()
    await page.getByLabel('Verified').waitFor()
    await saveShot(page, 'vendors-edit.png')
  })

  test('an unregistered custom component shows its name in the unknown node', async ({
    visit,
    browserContext,
  }) => {
    const rows = [{ id: 1, title: 'Hello' }]
    dashkit.register([
      defineResource({
        name: 'missing-widgets',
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
        transformer: (row) => ({ title: row.title }),
        validator: vine.object({}),
        form: () => [],
        table: () => [column('title'), column('mark').custom('missing-widget' as 'score-icon')],
      }),
    ])

    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await browserContext.loginAs(admin)
    const page = await visit('/admin/missing-widgets')
    await page.getByText('Unknown node type: "missing-widget"').waitFor()
  })
})