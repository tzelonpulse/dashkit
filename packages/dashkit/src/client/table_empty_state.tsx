import { Link } from '@inertiajs/react'
import { DynamicIcon } from 'lucide-react/dynamic.js'
import { useId } from 'react'
import { applyFilters, type FilterVisit } from './table_filters.js'
import { Button } from './ui/button.js'
import type { TableSchema } from './types.js'

/** Holds the icon's box while its chunk is still loading. Same idea as an icon cell. */
function EmptyIconSlot() {
  return <span className="inline-block size-12" aria-hidden="true" />
}

/**
 * Draws `meta.emptyState`. The server already chose the variant and the
 * copy. New uses `abilities.create`, which a read-only table has already
 * set to false. Clear filters is the toolbar reset with `{ search: true }`,
 * so it also drops `q`. The icon is decoration.
 */
export function TableEmptyState({ table, onApply }: { table: TableSchema; onApply: FilterVisit }) {
  const headingId = useId()
  const state = table.meta.emptyState
  const apply = applyFilters(table, onApply)
  if (!state) return null

  return (
    <div
      role="region"
      aria-labelledby={headingId}
      data-slot="empty-state"
      className="flex flex-col items-center gap-3 px-6 py-16 text-center"
    >
      {state.icon && (
        <span className="text-muted-foreground" aria-hidden="true">
          <DynamicIcon
            name={state.icon}
            className="size-12"
            aria-hidden="true"
            fallback={EmptyIconSlot}
          />
        </span>
      )}
      <h2 id={headingId} className="text-lg font-semibold">
        {state.heading}
      </h2>
      {state.description && (
        <p className="max-w-md text-sm text-muted-foreground">{state.description}</p>
      )}
      {state.variant === 'empty' && table.meta.abilities.create && (
        <Button asChild>
          <Link href={table.meta.urls.create}>New</Link>
        </Button>
      )}
      {state.variant === 'filtered' && (
        <Button variant="outline" onClick={() => apply('reset', { search: true })}>
          Clear filters
        </Button>
      )}
    </div>
  )
}
