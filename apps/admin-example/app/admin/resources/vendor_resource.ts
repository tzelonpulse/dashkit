import vine from '@vinejs/vine'
import { column, defineResource, entry, field, LucidSource, section } from '@tzelonpulse/dashkit'
import Vendor from '#models/vendor'

const swatches = ['#16a34a', '#dc2626', '#2563eb'] as const
const VENDOR_SWATCHES: readonly string[] = swatches

const verifiedColors = { true: 'success', false: 'danger', null: 'gray' } as const

interface VendorShape {
  domain: string | null
  riskProfileScore: number | null
  publicData?: { name: string | null; industry: string | null } | null
  tenantScores?: Array<{ tenantName: string; score: number }> | null
}

function vendorShape(row: VendorShape): VendorShape {
  return row
}

/**
 * Vendors pilot. Cells that need more than one column read the raw row
 * through `.state()`. The same callbacks work for a Lucid model and an
 * ApiSource object that nests `publicData` and `tenantScores`.
 */
export default defineResource({
  name: 'vendors',
  nav: { group: 'Catalog', label: 'Vendors' },
  source: new LucidSource(Vendor, { searchable: ['name', 'domain'] }),
  transformer: (vendor) => ({
    name: vendor.publicData?.name ?? null,
    domain: vendor.domain,
    industry: vendor.publicData?.industry ?? null,
    verified: vendor.verified,
    brandColor: vendor.brandColor,
  }),
  validator: vine.object({
    name: vine.string().trim().minLength(1).maxLength(255),
    domain: vine.string().trim().minLength(1).maxLength(255),
    industry: vine.string().trim().nullable().optional(),
    verified: vine.boolean().nullable(),
    brandColor: vine.enum(swatches),
  }),
  form: () => [
    section('Vendor', { columns: 2 }, [
      field.text('name'),
      field.text('domain'),
      field.text('industry').state((row) => vendorShape(row).publicData?.industry ?? null),
      field
        .checkbox('verified')
        .nullable()
        .trueLabel('Verified')
        .falseLabel('Unverified')
        .nullLabel('Unknown')
        .colors(verifiedColors),
      field.custom('color', 'brandColor', { swatches: VENDOR_SWATCHES }).label('Brand color'),
    ]),
    section('Profile', { key: 'profile' }, [
      entry.custom('pillar-summary', 'pillars').label('Tenants').state((row) => {
        const vendor = vendorShape(row)
        return (vendor.tenantScores ?? []).map((tenant) => ({
          name: tenant.tenantName,
          score: tenant.score,
        }))
      }),
    ]),
  ],
  table: () => [
    column('name')
      .label('Vendor')
      .custom('vendor')
      .state((row) => {
        const vendor = vendorShape(row)
        return { name: vendor.publicData?.name ?? null, domain: vendor.domain }
      })
      .sortable('name'),
    column('rating')
      .label('Rating')
      .custom('score-icon')
      .state((row) => {
        const vendor = vendorShape(row)
        return {
          score: vendor.riskProfileScore ?? null,
          tenants: (vendor.tenantScores ?? []).map((tenant) => ({
            name: tenant.tenantName,
            score: tenant.score,
          })),
        }
      })
      .sortable('riskProfileScore'),
    column('industry').state((row) => vendorShape(row).publicData?.industry ?? null),
    column('verified')
      .boolean()
      .trueLabel('Verified')
      .falseLabel('Unverified')
      .nullLabel('Unknown')
      .colors(verifiedColors),
    column('brandColor').label('Color').custom('color'),
  ],
})
