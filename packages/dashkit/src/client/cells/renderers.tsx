import type { ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { DynamicIcon } from 'lucide-react/dynamic.js'
import type { ColumnKind } from '../../schema/table_types.ts'
import {
  booleanCellLabel,
  formatMoneyValue,
  formatNumberValue,
} from '#shared/column_format'
import { Badge } from '../ui/badge'
import type { TableColumn } from '../types'
import { iconCellContent } from './icon_cell'
import {
  columnColorBadgeVariant,
  columnColorClassName,
  hexBadgeStyle,
  hexTextStyle,
  isNamedColumnColor,
  UNMAPPED_BADGE_VARIANT,
} from './colors'

export type CellRendererProps<K extends ColumnKind> = {
  column: Extract<TableColumn, { kind: K }>
  value: unknown
}

export type CellRenderer<K extends ColumnKind> = (props: CellRendererProps<K>) => ReactNode

function EmptyValue() {
  return <span className="text-muted-foreground">—</span>
}

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined
}

const textCell: CellRenderer<'text'> = ({ value }) => {
  if (isEmpty(value)) return <EmptyValue />
  return <span>{String(value)}</span>
}

const badgeCell: CellRenderer<'badge'> = ({ column, value }) => {
  if (isEmpty(value)) return <EmptyValue />
  const color = column.format?.colors?.[String(value)]
  if (color && !isNamedColumnColor(color)) {
    return <Badge style={hexBadgeStyle(color)}>{String(value)}</Badge>
  }
  const variant = color ? columnColorBadgeVariant[color] : UNMAPPED_BADGE_VARIANT
  return <Badge variant={variant}>{String(value)}</Badge>
}

const datetimeCell: CellRenderer<'datetime'> = ({ value }) => {
  if (isEmpty(value)) return <EmptyValue />
  return <span>{new Date(String(value)).toLocaleString()}</span>
}

const booleanCell: CellRenderer<'boolean'> = ({ value }) => {
  if (isEmpty(value)) return <EmptyValue />
  const label = booleanCellLabel(value)
  if (label === null) return <span>{String(value)}</span>
  const yes = label === 'Yes'
  const Icon = yes ? Check : X
  return (
    <span
      role="img"
      aria-label={label}
      className={yes ? 'inline-flex text-success' : 'inline-flex text-destructive'}
    >
      <Icon className="size-4" aria-hidden="true" />
    </span>
  )
}

const numberCell: CellRenderer<'number'> = ({ column, value }) => {
  if (isEmpty(value)) return <EmptyValue />
  return <span>{formatNumberValue(value, column.format)}</span>
}

const moneyCell: CellRenderer<'money'> = ({ column, value }) => {
  if (isEmpty(value)) return <EmptyValue />
  return <span>{formatMoneyValue(value, column.format)}</span>
}

/** Holds the icon's box while its chunk is still loading. */
function IconSlot() {
  return <span className="inline-block size-4" aria-hidden="true" />
}

const iconCell: CellRenderer<'icon'> = ({ column, value }) => {
  const content = iconCellContent(value, column.format.map)
  if (content.kind === 'empty') return <EmptyValue />
  if (content.kind === 'text') return <span>{content.text}</span>
  const color = column.format.colors?.[String(value)]
  const named = color !== undefined && isNamedColumnColor(color)
  return (
    <span
      role="img"
      aria-label={String(value)}
      className={
        named
          ? `inline-flex size-4 items-center justify-center ${columnColorClassName[color]}`
          : 'inline-flex size-4 items-center justify-center'
      }
      style={color !== undefined && !named ? hexTextStyle(color) : undefined}
    >
      <DynamicIcon
        name={content.name}
        className="size-4"
        aria-hidden="true"
        fallback={IconSlot}
      />
    </span>
  )
}

const imageCell: CellRenderer<'image'> = ({ column, value }) => {
  if (isEmpty(value) || value === '') return <EmptyValue />
  const { size, rounded } = column.format
  return (
    <img
      src={String(value)}
      alt={column.label}
      width={size}
      height={size}
      className={rounded ? 'rounded-full object-cover' : 'rounded-md object-cover'}
      style={{ width: size, height: size }}
    />
  )
}

/**
 * Lookup of cell renderers, one per `ColumnKind`. Custom cells (#16) plug
 * in here. `ResourceTable` only indexes this map — it does not grow a
 * switch of its own.
 */
export const cellRenderers: { [K in ColumnKind]: CellRenderer<K> } = {
  text: textCell,
  badge: badgeCell,
  datetime: datetimeCell,
  boolean: booleanCell,
  number: numberCell,
  money: moneyCell,
  icon: iconCell,
  image: imageCell,
}

export function renderCell(column: TableColumn, value: unknown): ReactNode {
  // Correlated union: the entry for `column.kind` expects that variant.
  // New kinds are added on `cellRenderers`; this lookup stays as it is.
  const render = cellRenderers[column.kind] as (props: {
    column: TableColumn
    value: unknown
  }) => ReactNode
  return render({ column, value })
}
