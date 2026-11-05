import type { ResourceDefinition } from '../define_resource.ts'
import { humanize } from '../fields.ts'
import type { FilterIndicator, TableEmptyState } from './table_types.ts'

/**
 * The same label the nav uses (`nav.label`, or `humanize(name)`), lowercased
 * so it sits in a sentence: `blog_posts` becomes "blog posts", and a nav
 * label "Stories" stays "stories" instead of being humanized again.
 */
function pluralLabel(resource: { name: string; nav?: { label?: string } }): string {
  return (resource.nav?.label ?? humanize(resource.name)).toLowerCase()
}

/**
 * Plain data for the client. Present only when the source reports
 * `total === 0`. An empty page past the last row keeps `total` above zero
 * and gets nothing here. `filtered` reuses the chip list: a non-empty
 * search, or one removable indicator. A `.removable(false)` chip does not
 * count, because Reset cannot clear it.
 */
export function resolveEmptyState<T>(
  resource: ResourceDefinition<T>,
  total: number,
  search: string | null,
  indicators: readonly FilterIndicator[]
): TableEmptyState | undefined {
  if (total !== 0) return undefined

  const label = pluralLabel(resource)
  const searched = search !== null && search !== ''
  const removable = indicators.some((chip) => chip.removable)
  if (searched || removable) {
    const onlySearch = searched && !removable
    return {
      variant: 'filtered',
      heading: onlySearch
        ? `No ${label} match your search`
        : `No ${label} match your filters`,
    }
  }

  const configured = resource.emptyState
  return {
    variant: 'empty',
    heading: configured?.heading ?? `No ${label}`,
    ...(configured?.description ? { description: configured.description } : {}),
    ...(configured?.icon ? { icon: configured.icon } : {}),
  }
}
