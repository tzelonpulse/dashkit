import { Columns3 } from 'lucide-react'
import { Button } from './ui/button.js'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from './ui/dropdown-menu.js'
import type { TableColumn } from './types.js'

/**
 * Toolbar picker. Only `.toggleable()` columns are listed. The menu stays
 * open so several columns can be changed together.
 */
export function ColumnPicker({
  columns,
  visibility,
  onVisibleChange,
}: {
  columns: readonly TableColumn[]
  visibility: Record<string, boolean>
  onVisibleChange: (columnKey: string, visible: boolean) => void
}) {
  const toggleable = columns.filter((column) => column.toggleable)
  if (toggleable.length === 0) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Columns3 />
          Columns
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {toggleable.map((column) => (
          <DropdownMenuCheckboxItem
            key={column.key}
            checked={visibility[column.key] === true}
            onCheckedChange={(checked) => onVisibleChange(column.key, checked === true)}
            onSelect={(event) => event.preventDefault()}
          >
            {column.label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
