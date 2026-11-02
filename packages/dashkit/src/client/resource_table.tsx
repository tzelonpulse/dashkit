import { Link, router } from '@inertiajs/react'
import { useEffect, useRef, useState } from 'react'
import { ActionBar } from './actions/action_bar'
import { ActionButton } from './actions/action_button'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Checkbox } from './ui/checkbox'
import { Input } from './ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table'
import { humanizeTitle } from './title'
import type { FilterSpec, TableColumn, TableSchema } from './types'

function cleanQuery(query: Record<string, unknown>) {
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') delete query[key]
    if (typeof value === 'object' && value !== null && Object.keys(value).length === 0) {
      delete query[key]
    }
  }
  return query
}

function reloadRelation(
  relation: string,
  queryKey: string,
  state: Record<string, unknown>
) {
  const query = state as Record<string, string | number | Record<string, string>>
  router.reload({
    only: ['relations'],
    data: { relation, [queryKey]: query },
  })
}

function tableState(table: TableSchema, overrides: Record<string, unknown> = {}) {
  return cleanQuery({
    page: table.pagination.page,
    ...(table.sort && { sort: table.sort.key, dir: table.sort.dir }),
    ...(table.search && { q: table.search }),
    ...(Object.keys(table.filters).length > 0 && { filter: table.filters }),
    ...overrides,
  })
}

/**
 * A row action 403 means the rendered permissions are stale. Reload only
 * the table (a partial reload, so hosts that dismiss toasts on navigation
 * keep the error on screen) and let the next schema hide the action.
 */
function refetchTable(table: TableSchema): Promise<void> {
  return new Promise((resolve) => {
    if (table.meta.embed) {
      const state = tableState(table) as Record<string, string | number | Record<string, string>>
      router.reload({
        only: ['relations'],
        data: { relation: table.meta.embed.relation, [table.meta.embed.query]: state },
        onFinish: () => resolve(),
      })
      return
    }
    router.reload({ only: ['table'], onFinish: () => resolve() })
  })
}

function visitIndex(table: TableSchema, overrides: Record<string, unknown>) {
  const state = tableState(table, overrides)

  if (table.meta.embed) {
    // Only the child table. Replacing the whole page would rebuild the owner
    // form from the saved record and hide fields the user has not saved yet.
    reloadRelation(table.meta.embed.relation, table.meta.embed.query, state)
    return
  }

  router.get(table.meta.urls.index, state as Record<string, string>, { preserveScroll: true })
}

const ALL_SENTINEL = '__all__'

function FilterSelect({ table, spec }: { table: TableSchema; spec: FilterSpec }) {
  const applied = table.filters[spec.key]

  function applyFilter(value: string) {
    const nextFilters = { ...table.filters }
    if (value === ALL_SENTINEL) delete nextFilters[spec.key]
    else nextFilters[spec.key] = value
    visitIndex(table, { filter: nextFilters, page: 1 })
  }

  return (
    <Select value={applied ?? ALL_SENTINEL} onValueChange={applyFilter}>
      <SelectTrigger size="sm" className="min-w-32">
        <span className="text-muted-foreground">{spec.label}:</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_SENTINEL}>All</SelectItem>
        {spec.options.map((option) => (
          <SelectItem key={String(option.value)} value={String(option.value)}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function CellValue({ column, value }: { column: TableColumn; value: unknown }) {
  if (value === null || value === undefined) {
    return <span className="text-muted-foreground">—</span>
  }
  if (column.kind === 'badge') {
    return <Badge variant="secondary">{String(value)}</Badge>
  }
  if (column.kind === 'datetime') {
    return <span>{new Date(String(value)).toLocaleString()}</span>
  }
  return <span>{String(value)}</span>
}

function SortableHeader({ table, column }: { table: TableSchema; column: TableColumn }) {
  if (!column.sortable) return <span>{column.label}</span>

  const isActive = table.sort?.key === column.key
  const nextDir = isActive && table.sort?.dir === 'asc' ? 'desc' : 'asc'
  const indicator = isActive ? (table.sort?.dir === 'asc' ? ' ↑' : ' ↓') : ''

  return (
    <button
      type="button"
      className="font-medium hover:underline"
      onClick={() => visitIndex(table, { sort: column.key, dir: nextDir, page: 1 })}
    >
      {column.label}
      {indicator}
    </button>
  )
}

/**
 * The one table renderer. The index page uses it full-size; a relation
 * manager embeds it (`embedded`) under the owner form.
 */
export function ResourceTable({
  table,
  embedded = false,
}: {
  table: TableSchema
  embedded?: boolean
}) {
  const [search, setSearch] = useState(table.search ?? '')
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  const selectable = table.meta.bulkActions.length > 0
  const [selected, setSelected] = useState<Array<string | number>>([])
  const rowIdsKey = table.rows.map((row) => String(row.id)).join(',')
  useEffect(() => setSelected([]), [rowIdsKey])

  function toggleRow(id: string | number, checked: boolean) {
    setSelected((current) => (checked ? [...current, id] : current.filter((item) => item !== id)))
  }

  function toggleAll(checked: boolean) {
    setSelected(checked ? table.rows.map((row) => row.id) : [])
  }

  function handleSearchChange(value: string) {
    setSearch(value)
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => visitIndex(table, { q: value, page: 1 }), 300)
  }

  const { page, lastPage, total } = table.pagination

  return (
    <div className="flex flex-col gap-4">
      {!embedded && (
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold">{humanizeTitle('view', table.resource)}</h1>
          {table.meta.abilities.create && (
            <Button asChild>
              <Link href={table.meta.urls.create}>New</Link>
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder="Search…"
          value={search}
          onChange={(event) => handleSearchChange(event.target.value)}
          className="max-w-xs"
        />
        {table.meta.filters.map((spec) => (
          <FilterSelect key={spec.key} table={table} spec={spec} />
        ))}
        {embedded && table.meta.abilities.create && (
          <Button asChild className="ml-auto">
            <Link href={table.meta.urls.create}>New</Link>
          </Button>
        )}
      </div>

      {selected.length > 0 && (
        <div className="flex items-center gap-3 rounded-md border bg-muted/50 px-3 py-2">
          <span className="text-sm text-muted-foreground">{selected.length} selected</span>
          {table.meta.bulkActions.map((action) => (
            <ActionButton
              key={`${action.name}:${selected.join(',')}`}
              action={action}
              recordIds={selected}
              onDone={() => setSelected([])}
            />
          ))}
        </div>
      )}

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {selectable && (
                <TableHead className="w-10">
                  <Checkbox
                    aria-label="Select all"
                    checked={selected.length > 0 && selected.length === table.rows.length}
                    onCheckedChange={(checked) => toggleAll(checked === true)}
                  />
                </TableHead>
              )}
              {table.columns.map((col) => (
                <TableHead key={col.key}>
                  <SortableHeader table={table} column={col} />
                </TableHead>
              ))}
              <TableHead className="w-32 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={table.columns.length + (selectable ? 2 : 1)}
                  className="h-24 text-center text-muted-foreground"
                >
                  No records.
                </TableCell>
              </TableRow>
            )}
            {table.rows.map((row) => (
              <TableRow
                key={String(row.id)}
                data-state={selected.includes(row.id) ? 'selected' : undefined}
              >
                {selectable && (
                  <TableCell>
                    <Checkbox
                      aria-label={`Select row ${row.id}`}
                      checked={selected.includes(row.id)}
                      onCheckedChange={(checked) => toggleRow(row.id, checked === true)}
                    />
                  </TableCell>
                )}
                {table.columns.map((col) => (
                  <TableCell key={col.key}>
                    <CellValue column={col} value={row.values[col.key]} />
                  </TableCell>
                ))}
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    {row.abilities.view && (
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`${table.meta.urls.index}/${row.id}`}>View</Link>
                      </Button>
                    )}
                    {row.abilities.update && (
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`${table.meta.urls.index}/${row.id}/edit`}>Edit</Link>
                      </Button>
                    )}
                    <ActionBar
                      actions={table.meta.actions.filter((action) =>
                        row.actions.includes(action.name)
                      )}
                      recordId={row.id}
                      onForbidden={() => refetchTable(table)}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          {total} record{total === 1 ? '' : 's'} · page {page} of {lastPage}
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => visitIndex(table, { page: page - 1 })}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= lastPage}
            onClick={() => visitIndex(table, { page: page + 1 })}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  )
}
