import { column } from '@adonisjs/lucid/orm'
import { VendorSchema } from '#database/schema'

export interface TenantScore {
  tenantName: string
  score: number
}

function triState(value: unknown): boolean | null {
  if (value === null || value === undefined) return null
  if (value === true || value === 1 || value === '1') return true
  if (value === false || value === 0 || value === '0') return false
  return null
}

export default class Vendor extends VendorSchema {
  /**
   * sqlite stores booleans as 0/1. `Boolean(null)` would be false, so null
   * stays null and the column can show Unknown.
   */
  @column({
    consume: (value: unknown) => triState(value),
    prepare: (value: boolean | null) => (value === null ? null : value ? 1 : 0),
  })
  declare verified: boolean | null

  @column({
    prepare: (value: TenantScore[] | null) => JSON.stringify(value ?? []),
    consume: (value: string | TenantScore[] | null) => {
      if (Array.isArray(value)) return value
      if (!value) return []
      return JSON.parse(value) as TenantScore[]
    },
  })
  declare tenantScores: TenantScore[] | null

  /** Same shape an ApiSource vendor object carries under `publicData`. */
  get publicData(): { name: string | null; industry: string | null } {
    return { name: this.name ?? null, industry: this.industry ?? null }
  }
}
