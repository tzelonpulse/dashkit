import type { NavConfig } from '../define_resource.ts'
import type { NavItem, NavSchema } from './nav_types.ts'

/** One sidebar candidate. `navProps` builds these from resources and pages. */
export interface NavEntry {
  label: string
  url: string
  nav?: NavConfig
  registrationIndex: number
}

export interface BuildNavOptions {
  brand: string
  /** When set, a Dashboard item is pinned first and matches only this URL. */
  dashboardUrl?: string
}

export async function buildNav(entries: NavEntry[], options: BuildNavOptions): Promise<NavSchema> {
  const visible = entries
    .filter((entry) => !entry.nav?.hidden)
    .sort((a, b) => {
      const sortA = a.nav?.sort ?? a.registrationIndex
      const sortB = b.nav?.sort ?? b.registrationIndex
      return sortA - sortB || a.registrationIndex - b.registrationIndex
    })

  const items: NavItem[] = await Promise.all(
    visible.map(async (entry) => {
      const badge = entry.nav?.badge ? await entry.nav.badge() : null
      return {
        label: entry.label,
        url: entry.url,
        ...(entry.nav?.group && { group: entry.nav.group }),
        ...(badge !== null && badge !== undefined && { badge }),
      }
    })
  )

  if (options.dashboardUrl) {
    items.unshift({ label: 'Dashboard', url: options.dashboardUrl, exact: true })
  }

  return { brand: options.brand, items }
}
