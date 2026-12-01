import { createServer, type Server } from 'node:http'
import { readFile, rm } from 'node:fs/promises'
import { test } from '@japa/runner'
import { allowConsole } from '#tests/helpers/console_guard'
import app from '@adonisjs/core/services/app'
import ace from '@adonisjs/core/services/ace'
import vine from '@vinejs/vine'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import { ApiSource, column, defineResource, entry, LucidSource, section } from '@tzelonpulse/dashkit'
import dashkit from '@tzelonpulse/dashkit/services/main'
import User from '#models/user'
import Vendor from '#models/vendor'

interface ApiVendor {
  domain: string | null
  verified: boolean | null
  brandColor: string | null
  riskProfileScore: number | null
  publicData?: { name: string | null; industry: string | null } | null
  tenantScores?: Array<{ tenantName: string; score: number }> | null
}

function apiVendor(row: Record<string, unknown>): ApiVendor {
  return row as unknown as ApiVendor
}

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

function vendorPayload(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Acme',
    domain: 'acme.test',
    industry: 'Software',
    verified: null,
    brandColor: '#16a34a',
    riskProfileScore: 80,
    tenantScores: [{ tenantName: 'North', score: 80 }],
    ...overrides,
  }
}

test.group('Dashkit custom components (Lucid)', (group) => {
  group.setup(async () => {
    await testUtils.db().migrate()
    dashkit.register([
      defineResource({
        name: 'vendors-baseline',
        nav: { hidden: true },
        source: new LucidSource(Vendor),
        transformer: (vendor) => ({
          name: vendor.name,
          domain: vendor.domain,
          verified: vendor.verified,
        }),
        validator: vine.object({ name: vine.string().optional() }),
        form: () => [],
        table: () => [column('name'), column('domain'), column('verified').boolean()],
      }),
    ])
  })
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('index state comes from the raw row and column props are not copied onto rows', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const vendor = await Vendor.create(vendorPayload())

    const response = await client.get('/admin/vendors').withInertia().loginAs(admin)
    response.assertStatus(200)
    const table = response.inertiaProps.table as {
      columns: Array<Record<string, unknown>>
      rows: Array<{ id: number; values: Record<string, unknown> }>
    }
    const rating = table.columns.find((item) => item.key === 'rating')
    assert.equal(rating?.kind, 'custom')
    assert.equal(rating?.component, 'score-icon')
    assert.deepEqual(rating?.props, {})
    const row = table.rows.find((item) => item.id === vendor.id)
    assert.deepEqual(row?.values.rating, { score: 80, tenants: [{ name: 'North', score: 80 }] })
    assert.deepEqual(row?.values.name, { name: 'Acme', domain: 'acme.test' })
    assert.equal(row?.values.industry, 'Software')
    assert.equal(row?.values.verified, null)
    assert.notProperty(row?.values ?? {}, 'props')
  })

  test('the view page renders a custom entry inside a section from .state()', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const vendor = await Vendor.create(vendorPayload({ verified: true }))
    const response = await client.get(`/admin/vendors/${vendor.id}`).withInertia().loginAs(admin)
    response.assertStatus(200)
    const schema = response.inertiaProps.schema as {
      operation: string
      layout: Array<{ key: string; type: string; children?: Array<Record<string, unknown>> }>
    }
    assert.equal(schema.operation, 'view')
    const profile = schema.layout.find((node) => node.key === 'profile')
    const pillars = profile?.children?.find((node) => node.key === 'pillars')
    assert.equal(pillars?.type, 'custom')
    assert.equal(pillars?.component, 'pillar-summary')
    assert.deepEqual(pillars?.value, [{ name: 'North', score: 80 }])
    const fields = schema.layout.find((node) => node.key === 'vendor')
    const color = fields?.children?.find((node) => node.key === 'brandColor')
    assert.equal(color?.type, 'custom')
    assert.deepEqual(color?.props, { swatches: ['#16a34a', '#dc2626', '#2563eb'] })
    const verified = fields?.children?.find((node) => node.key === 'verified')
    assert.equal(verified?.nullable, true)
    assert.equal(verified?.value, true)
    assert.equal(verified?.nullLabel, 'Unknown')
    assert.deepEqual(verified?.colors, { true: 'success', false: 'danger', null: 'gray' })
  })

  test('an invalid custom field value returns the normal error on that key', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const vendor = await Vendor.create(vendorPayload())
    const response = await client
      .put(`/admin/vendors/${vendor.id}`)
      .withCsrfToken()
      .loginAs(admin)
      .header('accept', 'application/json')
      .json({
        name: 'Acme',
        domain: 'acme.test',
        industry: 'Software',
        verified: null,
        brandColor: 'nope',
      })

    response.assertStatus(422)
    response.assertBodyContains({ errors: [{ field: 'brandColor' }] })
    await vendor.refresh()
    assert.equal(vendor.brandColor, '#16a34a')
  })

  test('a custom field value is saved like a built-in', async ({ client, assert }) => {
    const admin = await createAdmin()
    const response = await client
      .post('/admin/vendors')
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({
        name: 'Globex',
        domain: 'globex.test',
        industry: 'Logistics',
        verified: false,
        brandColor: '#2563eb',
      })

    response.assertStatus(200)
    const saved = await Vendor.findByOrFail('domain', 'globex.test')
    assert.equal(saved.brandColor, '#2563eb')
    assert.equal(saved.verified, false)
    assert.equal(saved.name, 'Globex')
  })

  test('.state() adds no queries beyond the same page without .state()', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Vendor.createMany(
      Array.from({ length: 25 }, (_, index) =>
        vendorPayload({
          name: `Vendor ${index + 1}`,
          domain: `v${index + 1}.test`,
          riskProfileScore: index,
          tenantScores: [{ tenantName: 'North', score: index }],
        })
      )
    )

    async function countQueries(path: string) {
      const sql: string[] = []
      const knex = db.connection().getReadClient()
      const onQuery = (query: { sql: string }) => {
        sql.push(query.sql)
      }
      knex.on('query', onQuery)
      try {
        const response = await client.get(path).qs({ perPage: 25 }).withInertia().loginAs(admin)
        response.assertStatus(200)
        const table = response.inertiaProps.table as { rows: unknown[] }
        assert.equal(table.rows.length, 25)
      } finally {
        knex.removeListener('query', onQuery)
      }
      return sql.length
    }

    // Warm both routes so the measured counts are the page itself.
    await countQueries('/admin/vendors-baseline')
    await countQueries('/admin/vendors')
    const baseline = await countQueries('/admin/vendors-baseline')
    const withState = await countQueries('/admin/vendors')
    assert.isAbove(baseline, 0)
    assert.equal(withState, baseline)
  })
})

test.group('Dashkit custom components (ApiSource)', (group) => {
  let server: Server
  const seen: string[] = []

  group.setup(async () => {
    await testUtils.db().migrate()
    const rows = [
      {
        id: 1,
        domain: 'acme.test',
        verified: null,
        brandColor: '#16a34a',
        riskProfileScore: 80,
        publicData: { name: 'Acme', industry: 'Software' },
        tenantScores: [{ tenantName: 'North', score: 80 }],
      },
      {
        id: 2,
        domain: 'globex.test',
        verified: false,
        brandColor: '#dc2626',
        riskProfileScore: 10,
        publicData: { name: 'Globex', industry: 'Logistics' },
        tenantScores: [{ tenantName: 'South', score: 10 }],
      },
    ]
    server = createServer((req, res) => {
      seen.push(`${req.method} ${req.url}`)
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      if (req.method === 'GET' && url.pathname === '/vendors') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ items: rows, total: rows.length }))
        return
      }
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end('{}')
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as { port: number }

    dashkit.register([
      defineResource({
        name: 'api-vendors',
        nav: { hidden: true },
        source: new ApiSource(`http://127.0.0.1:${port}/vendors`),
        transformer: (row) => {
          const vendor = apiVendor(row)
          return {
            name: vendor.publicData?.name ?? null,
            domain: vendor.domain,
            industry: vendor.publicData?.industry ?? null,
            verified: vendor.verified,
            brandColor: vendor.brandColor,
          }
        },
        validator: vine.object({ name: vine.string() }),
        form: () => [
          section('Profile', { key: 'profile' }, [
            entry.custom('pillar-summary', 'pillars').state((row) =>
              (apiVendor(row).tenantScores ?? []).map((tenant) => ({
                name: tenant.tenantName,
                score: tenant.score,
              }))
            ),
          ]),
        ],
        table: () => [
          column('name')
            .custom('vendor')
            .state((row) => {
              const vendor = apiVendor(row)
              return { name: vendor.publicData?.name ?? null, domain: vendor.domain }
            }),
          column('rating')
            .custom('score-icon')
            .state((row) => {
              const vendor = apiVendor(row)
              return {
                score: vendor.riskProfileScore ?? null,
                tenants: (vendor.tenantScores ?? []).map((tenant) => ({
                  name: tenant.tenantName,
                  score: tenant.score,
                })),
              }
            })
            .sortable('riskProfileScore'),
          column('industry').state((row) => apiVendor(row).publicData?.industry ?? null),
          column('verified').boolean().nullLabel('Unknown'),
        ],
      }),
    ])

    return () => {
      server.close()
    }
  })

  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('nested ApiSource rows use the same .state() shape as Lucid', async ({ client, assert }) => {
    const admin = await createAdmin()
    seen.length = 0
    const response = await client
      .get('/admin/api-vendors')
      .qs({ sort: 'rating', dir: 'desc' })
      .withInertia()
      .loginAs(admin)
    response.assertStatus(200)
    const table = response.inertiaProps.table as {
      rows: Array<{ id: number; values: Record<string, unknown> }>
      sort: { key: string; dir: string } | null
    }
    assert.deepEqual(table.rows[0]?.values.name, { name: 'Acme', domain: 'acme.test' })
    assert.deepEqual(table.rows[0]?.values.rating, {
      score: 80,
      tenants: [{ name: 'North', score: 80 }],
    })
    assert.equal(table.rows[0]?.values.industry, 'Software')
    assert.equal(table.rows[0]?.values.verified, null)
    assert.deepEqual(table.sort, { key: 'rating', dir: 'desc' })
    assert.isTrue(seen.some((line) => line.includes('sort=riskProfileScore')))
  })
})

test.group('make:dashkit custom components', (group) => {
  group.setup(() => testUtils.db().migrate())

  test('scaffolds a field, a column, and an entry, and refuses to overwrite them', async ({
    assert,
  }) => {
    allowConsole(/already exists/)
    const paths = [
      app.makePath('inertia/dashkit/fields/swatch_field.tsx'),
      app.makePath('inertia/dashkit/columns/swatch_column.tsx'),
      app.makePath('inertia/dashkit/entries/swatch_entry.tsx'),
    ]
    await Promise.all(paths.map((path) => rm(path, { force: true })))

    const field = await ace.exec('make:dashkit:field', ['Swatch'])
    const column = await ace.exec('make:dashkit:column', ['Swatch'])
    const entry = await ace.exec('make:dashkit:entry', ['Swatch'])
    assert.notEqual(field.exitCode, 1)
    assert.notEqual(column.exitCode, 1)
    assert.notEqual(entry.exitCode, 1)

    const fieldSource = await readFile(paths[0], 'utf8')
    const columnSource = await readFile(paths[1], 'utf8')
    const entrySource = await readFile(paths[2], 'utf8')
    assert.include(fieldSource, "from '@tzelonpulse/dashkit/types'")
    assert.include(columnSource, "from '@tzelonpulse/dashkit/types'")
    assert.include(entrySource, "from '@tzelonpulse/dashkit/types'")
    assert.include(fieldSource, "CustomFieldProps<'swatch'>")
    assert.include(columnSource, "CustomCellProps<'swatch'>")
    assert.include(entrySource, "CustomEntryProps<'swatch'>")
    assert.include(fieldSource, "interface CustomFields")
    assert.include(fieldSource, '/*')

    const again = await ace.exec('make:dashkit:field', ['Swatch'])
    assert.equal(again.exitCode, 1)
    assert.equal(await readFile(paths[0], 'utf8'), fieldSource)

    await Promise.all(paths.map((path) => rm(path, { force: true })))
    await Promise.all(
      ['fields', 'columns', 'entries'].map((directory) =>
        rm(app.makePath(`inertia/dashkit/${directory}`), { recursive: true, force: true })
      )
    )
  })
})
