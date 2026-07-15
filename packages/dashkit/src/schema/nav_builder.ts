import type { ResourceDefinition } from '../define_resource.ts'
import { humanize } from '../fields.ts'
import type { NavItem, NavSchema } from './nav_types.ts'

export interface BuildNavOptions {
  prefix: string
  brand: string
}

export async function buildNav(
  resources: ResourceDefinition<any>[],
  options: BuildNavOptions
): Promise<NavSchema> {
  const prefix = options.prefix.endsWith('/') ? options.prefix.slice(0, -1) : options.prefix

  const visible = resources
    .map((resource, index) => ({ resource, index }))
    .filter(({ resource }) => !resource.nav?.hidden)
    .sort((a, b) => {
      const sortA = a.resource.nav?.sort ?? a.index
      const sortB = b.resource.nav?.sort ?? b.index
      return sortA - sortB || a.index - b.index
    })

  const items: NavItem[] = []
  for (const { resource } of visible) {
    const badge = resource.nav?.badge ? await resource.nav.badge() : null
    items.push({
      label: resource.nav?.label ?? humanize(resource.name),
      url: `${prefix}/${resource.name}`,
      ...(resource.nav?.group && { group: resource.nav.group }),
      ...(badge !== null && badge !== undefined && { badge }),
    })
  }

  return { brand: options.brand, items }
}
