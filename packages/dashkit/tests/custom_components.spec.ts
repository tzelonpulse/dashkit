import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { buildForm, buildTable, column, defineResource, entry, field, section } from '../src/index.ts'
import { promoteFileFields } from '../src/controllers/handler_context.ts'
import { registerComponents, resolveComponent } from '../src/shared/component_registry.ts'
import type { DataSource } from '../src/data_source/types.ts'

interface VendorRow {
  id: number
  name: string
  domain: string
  industry: string | null
  verified: boolean | null
  brandColor: string | null
  riskProfileScore: number | null
  publicData: { name: string | null; industry: string | null }
  tenantScores: Array<{ tenantName: string; score: number }>
}

const acme: VendorRow = {
  id: 7,
  name: 'Acme',
  domain: 'acme.test',
  industry: 'serialized',
  verified: null,
  brandColor: '#16a34a',
  riskProfileScore: 80,
  publicData: { name: 'Acme', industry: 'Software' },
  tenantScores: [{ tenantName: 'North', score: 80 }],
}

function sourceOf(rows: VendorRow[]): DataSource<VendorRow> & { calls: Array<{ sort?: { key: string } }> } {
  const calls: Array<{ sort?: { key: string } }> = []
  return {
    calls,
    async list(params) {
      calls.push(params.sort ? { sort: params.sort } : {})
      return { rows, total: rows.length, page: params.page, perPage: params.perPage }
    },
    async find(id) {
      return rows.find((row) => String(row.id) === String(id)) ?? null
    },
    async create() {
      throw new Error('unused')
    },
    async update() {
      throw new Error('unused')
    },
    async delete() {},
  }
}

function vendorResource(source: DataSource<VendorRow>) {
  return defineResource<VendorRow>({
    name: 'vendors',
    source,
    transformer: (vendor) => ({
      name: vendor.name,
      domain: vendor.domain,
      industry: vendor.industry,
      verified: vendor.verified,
      brandColor: vendor.brandColor,
    }),
    validator: vine.compile(
      vine.object({
        brandColor: vine.string(),
      })
    ),
    form: () => [
      section('Vendor', { columns: 2 }, [
        field.custom('color', 'brandColor', { swatches: ['#16a34a'], key: 'hijack', visible: false }),
        field.text('industry').state((vendor: VendorRow) => vendor.publicData.industry),
        field.checkbox('verified').nullable().trueLabel('Verified').nullLabel('Unknown'),
      ]),
      section('Profile', { key: 'profile' }, [
        entry.custom('pillar-summary', 'pillars').state((vendor: VendorRow) =>
          vendor.tenantScores.map((tenant) => ({ name: tenant.tenantName, score: tenant.score }))
        ),
      ]),
    ],
    table: () => [
      column('name')
        .custom('vendor')
        .state((vendor: VendorRow) => ({ name: vendor.publicData.name, domain: vendor.domain })),
      column('rating')
        .custom('score-icon', { limit: 3 })
        .state((vendor: VendorRow) => ({
          score: vendor.riskProfileScore,
          tenants: vendor.tenantScores.map((tenant) => ({ name: tenant.tenantName, score: tenant.score })),
        }))
        .sortable('riskProfileScore'),
      column('verified').boolean().trueLabel('Verified').falseLabel('Unverified').nullLabel('Unknown'),
      column('industry').state((vendor: VendorRow) => vendor.publicData.industry),
    ],
  })
}

test.group('custom fields, columns, and entries', () => {
  test('custom field props stay under props and do not replace key, value, or visible', async ({
    assert,
  }) => {
    const source = sourceOf([acme])
    const form = await buildForm(vendorResource(source), {
      operation: 'edit',
      record: acme,
      prefix: '/admin',
    })
    const vendor = form.layout.find((node) => node.key === 'vendor')
    assert.equal(vendor && 'children' in vendor && vendor.children.length, 3)
    const brand = vendor && 'children' in vendor ? vendor.children[0] : undefined
    assert.equal(brand && 'type' in brand && brand.type, 'custom')
    if (!brand || !('type' in brand) || brand.type !== 'custom') return
    assert.equal(brand.key, 'brandColor')
    assert.equal(brand.component, 'color')
    assert.equal(brand.value, '#16a34a')
    assert.equal(brand.visible, true)
    assert.deepEqual(brand.props, { swatches: ['#16a34a'], key: 'hijack', visible: false })
    assert.equal(form.layout.some((node) => node.key === 'profile'), false)
  })

  test('a view entry uses .state() and create omits view-only entries', async ({ assert }) => {
    const source = sourceOf([acme])
    const resource = vendorResource(source)
    const view = await buildForm(resource, { operation: 'view', record: acme, prefix: '/admin' })
    const vendor = view.layout.find((node) => node.key === 'vendor')
    const industry = vendor && 'children' in vendor ? vendor.children.find((node) => node.key === 'industry') : undefined
    assert.equal(industry && 'value' in industry && industry.value, 'Software')
    const profile = view.layout.find((node) => node.key === 'profile')
    const pillars = profile && 'children' in profile ? profile.children[0] : undefined
    assert.deepEqual(pillars && 'value' in pillars ? pillars.value : null, [{ name: 'North', score: 80 }])

    const edit = await buildForm(resource, { operation: 'edit', record: acme, prefix: '/admin' })
    const edited = edit.layout.find((node) => node.key === 'vendor')
    const editedIndustry =
      edited && 'children' in edited ? edited.children.find((node) => node.key === 'industry') : undefined
    assert.equal(editedIndustry && 'value' in editedIndustry && editedIndustry.value, 'serialized')
  })

  test('props and .state() reject values that are not plain JSON', async ({ assert }) => {
    assert.throws(
      () => column('rating').custom('score-icon', { when: new Date() } as never),
      /column\("rating"\)\.custom\("score-icon"\) must be plain JSON \(Date values are not allowed\)/
    )
    assert.throws(
      () => field.custom('color', 'brandColor', { swatches: ['#fff'], note: undefined } as never),
      /field\.custom\("color", "brandColor"\) must be plain JSON \(undefined is not allowed\)/
    )
    await assert.rejects(async () => {
      const source = sourceOf([acme])
      const resource = defineResource<VendorRow>({
        name: 'vendors',
        source,
        transformer: () => ({}),
        validator: vine.compile(vine.object({})),
        form: () => [],
        table: () => [column('rating').state(async () => ({ score: 1 }))],
      })
      await buildTable(resource, { page: 1, perPage: 15, prefix: '/admin' })
    }, /column\("rating"\)\.state\(\) must be synchronous/)
  })

  test('column props are serialized once and .state() values stay on the row', async ({ assert }) => {
    const source = sourceOf([acme, { ...acme, id: 8, riskProfileScore: 10, tenantScores: [] }])
    const table = await buildTable(vendorResource(source), {
      page: 1,
      perPage: 25,
      prefix: '/admin',
      sort: { key: 'rating', dir: 'desc' },
    })
    const rating = table.columns.find((item) => item.key === 'rating')
    assert.equal(rating?.kind, 'custom')
    if (rating?.kind !== 'custom') return
    assert.equal(rating.component, 'score-icon')
    assert.deepEqual(rating.props, { limit: 3 })
    assert.equal(source.calls[0]?.sort?.key, 'riskProfileScore')
    assert.deepEqual(table.sort, { key: 'rating', dir: 'desc' })
    assert.deepEqual(table.rows[0]?.values.rating, {
      score: 80,
      tenants: [{ name: 'North', score: 80 }],
    })
    assert.deepEqual(table.rows[0]?.values.name, { name: 'Acme', domain: 'acme.test' })
    assert.equal(table.rows[0]?.values.verified, null)
    assert.equal(table.rows[0]?.values.industry, 'Software')
    assert.notProperty(table.rows[0]?.values.rating as object, 'limit')
    const verified = table.columns.find((item) => item.key === 'verified')
    assert.deepEqual(verified && 'format' in verified ? verified.format : null, {
      trueLabel: 'Verified',
      falseLabel: 'Unverified',
      nullLabel: 'Unknown',
    })
  })

  test('a .state() column cannot be sorted without a source key', ({ assert }) => {
    assert.throws(
      () => column('rating').custom('score-icon').state(() => ({ score: 1 })).sortable(),
      /column\("rating"\)\.sortable\(\) needs a source key/
    )
    assert.throws(
      () => column('industry').sortable().state(() => 'Software'),
      /column\("industry"\)\.sortable\(\) needs a source key/
    )
  })

  test('registering the same component is a no-op and a different one throws', ({ assert }) => {
    const first = () => null
    const second = () => null
    registerComponents('field', { swatch: first })
    registerComponents('field', { swatch: first })
    assert.equal(resolveComponent('field', 'swatch'), first)
    assert.throws(
      () => registerComponents('field', { swatch: second }),
      /dashkit field "swatch" is already registered with a different component/
    )
    assert.isUndefined(resolveComponent('column', 'missing-cell'))
    assert.isUndefined(resolveComponent('entry', 'missing-entry'))
  })

  test('promoteFileFields leaves a custom field value untouched', async ({ assert }) => {
    const source = sourceOf([acme])
    const resource = defineResource<VendorRow>({
      name: 'vendors',
      source,
      transformer: () => ({}),
      validator: vine.compile(vine.object({})),
      form: () => [field.custom('color', 'brandColor', { swatches: ['#fff'] })],
    })
    const payload = { brandColor: '#fff' }
    const uploads = {
      promote() {
        throw new Error('custom field was treated as a file')
      },
    }
    const stale = await promoteFileFields(resource, payload, uploads as never)
    assert.deepEqual(stale, [])
    assert.deepEqual(payload, { brandColor: '#fff' })
  })
})
