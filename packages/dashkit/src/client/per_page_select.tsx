import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select.js'
import type { TableSchema } from './types.js'

/** No translation catalog. One string, used as the accessible name. */
const ROWS_PER_PAGE_LABEL = 'Rows per page'

/**
 * Shown only for a declared list of two or more sizes, and only when the
 * table has more rows than the smallest size. An empty table already has
 * `meta.emptyState` and stays without the control.
 */
function showPerPageSelect(table: TableSchema): boolean {
  const options = table.pagination.options
  if (!options || options.length < 2) return false
  if (table.meta.emptyState) return false
  const smallest = Math.min(...options)
  return table.pagination.total > smallest
}

export function PerPageSelect({
  table,
  onChange,
}: {
  table: TableSchema
  onChange: (perPage: number) => void
}) {
  const options = table.pagination.options
  if (!options || !showPerPageSelect(table)) return null

  return (
    <div data-slot="per-page-select" className="flex items-center gap-2">
      <span className="text-sm text-muted-foreground">Per page</span>
      <Select value={String(table.pagination.perPage)} onValueChange={(value) => onChange(Number(value))}>
        <SelectTrigger size="sm" aria-label={ROWS_PER_PAGE_LABEL}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={String(option)}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span className="sr-only" aria-live="polite">
        {table.pagination.perPage} rows per page
      </span>
    </div>
  )
}
