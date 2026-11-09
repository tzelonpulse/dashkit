import type { ReactNode } from 'react'
import { Check, Minus, X } from 'lucide-react'
import { DynamicIcon } from 'lucide-react/dynamic.js'
import type { ColumnKind } from '../../schema/table_types.js'
import {
  booleanStateLabel,
  formatMoneyValue,
  formatNumberValue,
  readBooleanState,
  type BooleanStateColors,
} from '#shared/column_format'
import { resolveCell } from '../custom_registry.js'
import { UnknownNode } from '../unknown_node.js'
import { Badge } from '../ui/badge.js'
import type { TableColumn, TableRow } from '../types.js'
import { iconCellContent } from './icon_cell.js'
import {
  columnColorBadgeVariant,
  columnColorClassName,
  hexBadgeStyle,
  hexTextStyle,
  isNamedColumnColor,
  UNMAPPED_BADGE_VARIANT,
} from './colors.js'

export type CellRow = Pick<TableRow, 'id' | 'abilities' | 'actions'>

export type CellRendererProps<K extends ColumnKind> = {
  column: Extract<TableColumn, { kind: K }>
  value: unknown
  row: CellRow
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

const DEFAULT_BOOLEAN_COLOR = {
  true: 'success',
  false: 'danger',
  null: 'gray',
} as const

function explicitBooleanText(
  state: true | false | null,
  format: { trueLabel?: string; falseLabel?: string; nullLabel?: string } | undefined
): string | undefined {
  if (state === true) return format?.trueLabel
  if (state === false) return format?.falseLabel
  return format?.nullLabel
}

/** Null stays the empty dash until the column opts into that state. */
function nullBooleanIsVisible(format: {
  nullLabel?: string
  colors?: BooleanStateColors
} | undefined): boolean {
  return format?.nullLabel !== undefined || format?.colors?.null !== undefined
}

function booleanIconColor(
  state: true | false | null,
  colors: BooleanStateColors | undefined
): string {
  const chosen = state === true ? colors?.true : state === false ? colors?.false : colors?.null
  if (chosen) return chosen
  if (state === true) return DEFAULT_BOOLEAN_COLOR.true
  if (state === false) return DEFAULT_BOOLEAN_COLOR.false
  return DEFAULT_BOOLEAN_COLOR.null
}

const booleanCell: CellRenderer<'boolean'> = ({ column, value }) => {
  const read = readBooleanState(value)
  if (read.kind === 'raw') return <span>{String(value)}</span>
  if (read.state === null && !nullBooleanIsVisible(column.format)) return <EmptyValue />
  const text = explicitBooleanText(read.state, column.format)
  const label = text ?? booleanStateLabel(read.state, column.format)
  const color = booleanIconColor(read.state, column.format?.colors)
  const named = isNamedColumnColor(color)
  const Icon = read.state === true ? Check : read.state === false ? X : Minus
  return (
    <span
      role="img"
      aria-label={label}
      className={
        named ? `inline-flex items-center gap-1 ${columnColorClassName[color]}` : 'inline-flex items-center gap-1'
      }
      style={named ? undefined : hexTextStyle(color)}
    >
      <Icon className="size-4" aria-hidden="true" />
      {text !== undefined ? <span>{text}</span> : null}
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

const customCell: CellRenderer<'custom'> = ({ column, value, row }) => {
  const Cell = resolveCell(column.component)
  if (!Cell) return <UnknownNode type={column.component} />
  return <Cell value={value} row={row} column={column} />
}

/**
 * Lookup of cell renderers, one per `ColumnKind`. The custom member asks
 * the column registry. `ResourceTable` only indexes this map.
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
  custom: customCell,
}

export function renderCell(column: TableColumn, value: unknown, row: CellRow): ReactNode {
  // Correlated union: the entry for `column.kind` expects that variant.
  // New kinds are added on `cellRenderers`; this lookup stays as it is.
  const render = cellRenderers[column.kind] as (props: {
    column: TableColumn
    value: unknown
    row: CellRow
  }) => ReactNode
  return render({ column, value, row })
}
