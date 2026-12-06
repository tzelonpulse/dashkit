import { Link, router } from '@inertiajs/react'
import { Fragment, useRef, useState } from 'react'
import { formatSummaryValue } from '#shared/column_format'
import { ActionBar } from './actions/action_bar.js'
import { ActionButton } from './actions/action_button.js'
import { useColumnVisibility } from './column_visibility.js'
import { ColumnPicker } from './column_picker.js'
import { renderCell } from './cells/renderers.js'
import { TableEmptyState } from './table_empty_state.js'
import { ActiveFilterChips, FilterControls, type FilterVisit } from './table_filters.js'
import { Button } from './ui/button.js'
import { Checkbox } from './ui/checkbox.js'
import { Input } from './ui/input.js'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select.js'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table.js'
import { PageHeader } from './page_header.js'
import { PerPageSelect } from './per_page_select.js'
import { humanizeTitle } from './title.js'
import type { ColumnSummary, TableColumn, TableRow as TableRowData, TableSchema } from './types.js'

function indexHeading(table: TableSchema) {
  return (
    <PageHeader
      title={humanizeTitle('view', table.resource)}
      actions={
        table.meta.abilities.create ? (
          <Button asChild>
            <Link href={table.meta.urls.create}>New</Link>
          </Button>
        ) : null
      }
    />
  )
}

/** A title row whenever the group value changes, compared with `===`. */
function groupTitleBefore(rows: TableSchema['rows'], index: number): boolean {
  const group = rows[index]?.__group
  if (!group) return false
  const previous = rows[index - 1]?.__group
  if (!previous) return true
  return previous.value !== group.value
}

function columnShown(column: TableColumn, visibility: Record<string, boolean>): boolean {
  return !column.toggleable || visibility[column.key] === true
}

function cleanQuery(query: Record<string, unknown>) {
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) {
      delete query[key]
      continue
    }
    // Keep '' inside `filter` so a cleared default stays cleared, and keep
    // an empty filter object so a reset replaces the previous query instead
    // of merging with it.
    if (key === 'filter' && typeof value === 'object') {
      const filters = value as Record<string, unknown>
      for (const [filterKey, filterValue] of Object.entries(filters)) {
        if (filterValue === undefined || filterValue === null) delete filters[filterKey]
      }
      continue
    }
    if (value === '') delete query[key]
    else if (typeof value === 'object' && Object.keys(value).length === 0) delete query[key]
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

const NO_GROUP = '\0'

/**
 * 15 is the default only when the resource declares none. A declared
 * default is on the payload, with or without options. The default is
 * omitted so a previous ?perPage= does not stick.
 */
function queryPerPage(table: TableSchema, overrides: Record<string, unknown>): number | undefined {
  const fallback = table.pagination.defaultPerPage ?? 15
  const next = overrides.perPage === undefined ? table.pagination.perPage : Number(overrides.perPage)
  return next === fallback ? undefined : next
}

function tableState(table: TableSchema, overrides: Record<string, unknown> = {}) {
  const state = cleanQuery({
    page: table.pagination.page,
    ...(table.sort && { sort: table.sort.key, dir: table.sort.dir }),
    ...(table.group && {
      group: table.group.key,
      ...(table.group.dir === 'desc' ? { groupDir: 'desc' } : {}),
    }),
    ...(table.search && { q: table.search }),
    ...(Object.keys(table.filters).length > 0 && { filter: table.filters }),
    ...overrides,
  })
  // Set after cleanQuery, which deletes undefined. Inertia merges, and
  // undefined drops the key.
  state.perPage = queryPerPage(table, overrides)
  return state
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

function visitIndex(
  table: TableSchema,
  overrides: Record<string, unknown>,
  options?: { search?: boolean; clearGroup?: boolean; clearGroupDir?: boolean }
) {
  const state = tableState(table, overrides)
  // Inertia merges the query. Omitting a key keeps it. `undefined`
  // overwrites it, and stringify then drops the key. cleanQuery would
  // delete that `undefined`, so set it after.
  if (options?.search) state.q = undefined
  if (options?.clearGroup) {
    state.group = undefined
    state.groupDir = undefined
  }
  if (options?.clearGroupDir) state.groupDir = undefined

  if (table.meta.embed) {
    // Only the child table. Replacing the whole page would rebuild the owner
    // form from the saved record and hide fields the user has not saved yet.
    // router.reload already sets preserveState and preserveScroll.
    reloadRelation(table.meta.embed.relation, table.meta.embed.query, state)
    return
  }

  // A GET otherwise gets a new page key and the search input remounts.
  // preserveState keeps the key. only reloads the table. Each query stays
  // its own history entry, so back and forward restore it.
  router.get(table.meta.urls.index, state as Record<string, string>, {
    only: ['table'],
    preserveScroll: true,
    preserveState: true,
  })
}

function CellValue({ column, row }: { column: TableColumn; row: TableRowData }) {
  return renderCell(column, row.values[column.key], row)
}

function SummaryCell({ column, items }: { column: TableColumn; items: ColumnSummary[] | undefined }) {
  if (!items || items.length === 0) return null
  return (
    <div className="flex flex-col gap-1">
      {items.map((item) => (
        <div key={item.kind}>
          <div className="text-xs font-normal text-muted-foreground">{item.label}</div>
          <div>{formatSummaryValue(item.kind, item.value, column)}</div>
        </div>
      ))}
    </div>
  )
}

function visibleSummaries(columns: TableColumn[], summaries: TableSchema['summaries']): boolean {
  if (!summaries) return false
  return columns.some((column) => (summaries[column.key]?.length ?? 0) > 0)
}

function SummaryFooter({
  table,
  columns,
  selectable,
}: {
  table: TableSchema
  columns: TableColumn[]
  selectable: boolean
}) {
  if (!visibleSummaries(columns, table.summaries)) return null
  return (
    <TableFooter>
      <TableRow>
        {selectable && <TableCell />}
        {columns.map((column) => (
          <TableCell key={column.key}>
            <SummaryCell column={column} items={table.summaries?.[column.key]} />
          </TableCell>
        ))}
        <TableCell />
      </TableRow>
    </TableFooter>
  )
}

/** Shown under the empty state, where the table footer is not on screen. */
function SummaryStrip({ table, columns }: { table: TableSchema; columns: TableColumn[] }) {
  if (!visibleSummaries(columns, table.summaries)) return null
  return (
    <div
      role="region"
      aria-label="Column summaries"
      className="flex flex-wrap gap-6 border-t px-3 py-3 text-sm"
    >
      {columns.map((column) => {
        const items = table.summaries?.[column.key]
        if (!items || items.length === 0) return null
        return (
          <div key={column.key}>
            <div className="text-xs text-muted-foreground">{column.label}</div>
            <SummaryCell column={column} items={items} />
          </div>
        )
      })}
    </div>
  )
}

function GroupControl({ table }: { table: TableSchema }) {
  const groups = table.groups
  if (!groups || groups.length === 0) return null
  const active = table.group
  return (
    <>
      <Select
        value={active?.key ?? NO_GROUP}
        onValueChange={(key) => {
          if (key === NO_GROUP) {
            visitIndex(table, { page: 1 }, { clearGroup: true })
            return
          }
          visitIndex(table, { group: key, page: 1 })
        }}
      >
        <SelectTrigger size="sm" className="min-w-36" aria-label="Group">
          <span className="text-muted-foreground">Group:</span>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_GROUP}>No grouping</SelectItem>
          {groups.map((item) => (
            <SelectItem key={item.key} value={item.key}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {active && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-pressed={active.dir === 'desc'}
          aria-label="Reverse group order"
          onClick={() =>
            active.dir === 'desc'
              ? visitIndex(table, { page: 1 }, { clearGroupDir: true })
              : visitIndex(table, { groupDir: 'desc', page: 1 })
          }
        >
          {active.dir === 'desc' ? 'Z–A' : 'A–Z'}
        </Button>
      )}
    </>
  )
}

function DataRows({
  table,
  columns,
  selectable,
  selected,
  toggleRow,
}: {
  table: TableSchema
  columns: TableColumn[]
  selectable: boolean
  selected: Array<string | number>
  toggleRow: (id: string | number, checked: boolean) => void
}) {
  const span = columns.length + (selectable ? 1 : 0) + 1
  return table.rows.map((row, index) => (
    <Fragment key={String(row.id)}>
      {groupTitleBefore(table.rows, index) && (
        <TableRow
          aria-label={`Group ${row.__group?.title ?? ''}`}
          className="bg-muted/40 hover:bg-muted/40"
        >
          <TableCell colSpan={span} className="font-medium">
            {row.__group?.title}
          </TableCell>
        </TableRow>
      )}
      <TableRow data-state={selected.includes(row.id) ? 'selected' : undefined}>
        {selectable && (
          <TableCell>
            <Checkbox
              aria-label={`Select row ${row.id}`}
              checked={selected.includes(row.id)}
              onCheckedChange={(checked) => toggleRow(row.id, checked === true)}
            />
          </TableCell>
        )}
        {columns.map((col) => (
          <TableCell key={col.key}>
            <CellValue column={col} row={row} />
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
              actions={table.meta.actions.filter(
                (action) => row.actions.includes(action.name) || row.disabledActions?.[action.name]
              )}
              disabledActions={row.disabledActions}
              recordId={row.id}
              context="table"
              onForbidden={() => refetchTable(table)}
              onRefresh={() => refetchTable(table)}
            />
          </div>
        </TableCell>
      </TableRow>
    </Fragment>
  ))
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

function toolbarVisible(headerCount: number, showNew: boolean): boolean {
  return headerCount > 0 || showNew
}

/** Attach, and New on an embedded table. Both sit at the end of the filter row. */
function RelationToolbar({ table, embedded }: { table: TableSchema; embedded: boolean }) {
  const headers = table.meta.headerActions ?? []
  const showNew = embedded && table.meta.abilities.create
  if (!toolbarVisible(headers.length, showNew)) return null
  return (
    <div className="ml-auto flex items-center gap-2">
      {headers.map((action) => (
        <ActionButton
          key={action.name}
          action={action}
          context="table"
          onRefresh={() => refetchTable(table)}
        />
      ))}
      <NewRecordButton table={table} show={showNew} />
    </div>
  )
}

function NewRecordButton({ table, show }: { table: TableSchema; show: boolean }) {
  if (!show) return null
  return (
    <Button asChild>
      <Link href={table.meta.urls.create}>New</Link>
    </Button>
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
  const rowIdsKey = table.rows.map((row) => String(row.id)).join(',')
  const [selection, setSelection] = useState<{ key: string; ids: Array<string | number> }>({
    key: rowIdsKey,
    ids: [],
  })
  // A selection belongs to one page of row ids. List visits keep this
  // component mounted, so a different page stores an empty selection.
  // Leaving the previous ids in state would check those rows again when
  // the user came back to them.
  if (selection.key !== rowIdsKey) {
    setSelection({ key: rowIdsKey, ids: [] })
  }
  // The mismatch render is discarded, so the painted ids already belong to this page.
  const selected = selection.ids

  function updateSelected(update: (current: Array<string | number>) => Array<string | number>) {
    setSelection((current) => {
      const ids = current.key === rowIdsKey ? current.ids : []
      return { key: rowIdsKey, ids: update(ids) }
    })
  }

  function toggleRow(id: string | number, checked: boolean) {
    updateSelected((current) => (checked ? [...current, id] : current.filter((item) => item !== id)))
  }

  function toggleAll(checked: boolean) {
    updateSelected(() => (checked ? table.rows.map((row) => row.id) : []))
  }

  function handleSearchChange(value: string) {
    setSearch(value)
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => visitIndex(table, { q: value, page: 1 }), 300)
  }

  const { page, lastPage, total } = table.pagination
  const onApply: FilterVisit = (filters, options) => {
    // Clear filters drops `q`. The visit preserves component state, so the
    // input has to be cleared here. Reset leaves the search alone.
    if (options?.search) setSearch('')
    visitIndex(table, { filter: filters, page: 1 }, options)
  }
  const { visibility, setVisible } = useColumnVisibility(
    table.meta.prefix,
    table.resource,
    table.columns
  )
  const columns = table.columns.filter((column) => columnShown(column, visibility))

  return (
    <div className="flex flex-col gap-4">
      {!embedded && indexHeading(table)}

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            placeholder="Search…"
            value={search}
            onChange={(event) => handleSearchChange(event.target.value)}
            className="max-w-xs"
          />
          <FilterControls table={table} onApply={onApply} />
          <GroupControl table={table} />
          <ColumnPicker columns={table.columns} visibility={visibility} onVisibleChange={setVisible} />
          <RelationToolbar table={table} embedded={embedded} />
        </div>
        <ActiveFilterChips table={table} onApply={onApply} />
      </div>

      {selected.length > 0 && (
        <div className="flex items-center gap-3 rounded-md border bg-muted/50 px-3 py-2">
          <span className="text-sm text-muted-foreground">{selected.length} selected</span>
          {table.meta.bulkActions.map((action) => (
            <ActionButton
              key={`${action.name}:${selected.join(',')}`}
              action={action}
              recordIds={selected}
              context="table"
              onDone={() => updateSelected(() => [])}
              onRefresh={() => refetchTable(table)}
            />
          ))}
        </div>
      )}

      <div className="rounded-md border">
        {table.meta.emptyState ? (
          <>
            <TableEmptyState table={table} onApply={onApply} />
            <SummaryStrip table={table} columns={columns} />
          </>
        ) : (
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
                {columns.map((col) => (
                  <TableHead key={col.key}>
                    <SortableHeader table={table} column={col} />
                  </TableHead>
                ))}
                <TableHead className="w-32 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <DataRows
                table={table}
                columns={columns}
                selectable={selectable}
                selected={selected}
                toggleRow={toggleRow}
              />
            </TableBody>
            <SummaryFooter table={table} columns={columns} selectable={selectable} />
          </Table>
        )}
      </div>

      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          {total} record{total === 1 ? '' : 's'} · page {page} of {lastPage}
        </span>
        <div className="flex items-center gap-3">
          <PerPageSelect
            table={table}
            onChange={(perPage) => visitIndex(table, { perPage, page: 1 })}
          />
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
    </div>
  )
}
