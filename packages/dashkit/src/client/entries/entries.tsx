import { Check, Minus, X } from 'lucide-react'
import { booleanStateLabel, readBooleanState } from '#shared/column_format'
import { Badge } from '../ui/badge.js'
import { columnColorClassName, hexTextStyle, isNamedColumnColor } from '../cells/colors.js'
import type {
  CheckboxListNode,
  DisplayProps,
  FileNode,
  OptionSpec,
  RelationSelectNode,
  SelectNode,
} from '../types.js'
import { EmptyValue, EntryShell } from './entry_shell.js'

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === ''
}

export function TextEntry({ node, value }: DisplayProps) {
  return (
    <EntryShell node={node}>
      {isEmpty(value) ? <EmptyValue /> : <span>{String(value)}</span>}
    </EntryShell>
  )
}

export function TextareaEntry({ node, value }: DisplayProps) {
  return (
    <EntryShell node={node}>
      {isEmpty(value) ? (
        <EmptyValue />
      ) : (
        <p className="whitespace-pre-wrap">{String(value)}</p>
      )}
    </EntryShell>
  )
}

/** Shows the option LABEL (not the raw value), as a badge */
export function SelectEntry({ node, value }: DisplayProps) {
  const options = (node as SelectNode).options ?? []
  const option = options.find((candidate) => String(candidate.value) === String(value))

  return (
    <EntryShell node={node}>
      {isEmpty(value) ? <EmptyValue /> : <Badge variant="secondary">{option?.label ?? String(value)}</Badge>}
    </EntryShell>
  )
}

export function DatetimeEntry({ node, value }: DisplayProps) {
  return (
    <EntryShell node={node}>
      {isEmpty(value) ? <EmptyValue /> : <span>{new Date(String(value)).toLocaleString()}</span>}
    </EntryShell>
  )
}

/** The server pre-resolved valueLabel — never show a raw id */
export function RelationEntry({ node, value }: DisplayProps) {
  const relationNode = node as RelationSelectNode

  return (
    <EntryShell node={node}>
      {isEmpty(value) ? <EmptyValue /> : <span>{relationNode.valueLabel ?? String(value)}</span>}
    </EntryShell>
  )
}

function booleanLabels(node: DisplayProps['node']) {
  return node as DisplayProps['node'] & {
    trueLabel?: string
    falseLabel?: string
    nullLabel?: string
    colors?: { true?: string; false?: string; null?: string }
  }
}

function explicitEntryText(
  state: true | false | null,
  labels: { trueLabel?: string; falseLabel?: string; nullLabel?: string }
): string | undefined {
  if (state === true) return labels.trueLabel
  if (state === false) return labels.falseLabel
  return labels.nullLabel
}

function BooleanMark({
  state,
  label,
  color,
  showText,
}: {
  state: true | false | null
  label: string
  color?: string
  showText: boolean
}) {
  const Icon = state === true ? Check : state === false ? X : Minus
  const named = color !== undefined && isNamedColumnColor(color)
  const tone = named ? columnColorClassName[color] : state === null ? 'text-muted-foreground' : ''
  return (
    <span
      role="img"
      aria-label={label}
      className={`inline-flex items-center gap-1 ${tone}`}
      style={color !== undefined && !named ? hexTextStyle(color) : undefined}
    >
      <Icon className="size-4" aria-hidden="true" />
      {showText ? <span>{label}</span> : null}
    </span>
  )
}

export function BooleanEntry({ node, value }: DisplayProps) {
  const read = readBooleanState(value)
  const labels = booleanLabels(node)
  const nullVisible = labels.nullLabel !== undefined || labels.colors?.null !== undefined
  if (read.kind === 'raw') {
    return (
      <EntryShell node={node}>
        {isEmpty(value) ? <EmptyValue /> : <span>{String(value)}</span>}
      </EntryShell>
    )
  }
  if (read.state === null && !nullVisible) {
    return (
      <EntryShell node={node}>
        <EmptyValue />
      </EntryShell>
    )
  }
  const text = explicitEntryText(read.state, labels)
  const label = text ?? booleanStateLabel(read.state, labels)
  if (!labels.colors) {
    return (
      <EntryShell node={node}>
        <Badge variant={read.state ? 'secondary' : 'outline'}>{label}</Badge>
      </EntryShell>
    )
  }
  const color =
    read.state === true ? labels.colors.true : read.state === false ? labels.colors.false : labels.colors.null
  return (
    <EntryShell node={node}>
      <BooleanMark state={read.state} label={label} color={color} showText={text !== undefined} />
    </EntryShell>
  )
}

/** One badge per selected option, showing labels */
export function OptionListEntry({ node, value }: DisplayProps) {
  const options = (node as CheckboxListNode).options ?? []
  const selected = Array.isArray(value) ? (value as Array<OptionSpec['value']>) : []

  return (
    <EntryShell node={node}>
      {selected.length === 0 ? (
        <EmptyValue />
      ) : (
        <div className="flex flex-wrap gap-1">
          {selected.map((candidate) => {
            const option = options.find((entry) => String(entry.value) === String(candidate))
            return (
              <Badge key={String(candidate)} variant="secondary">
                {option?.label ?? String(candidate)}
              </Badge>
            )
          })}
        </div>
      )}
    </EntryShell>
  )
}

/** Hidden fields never display */
export function HiddenEntry(_props: DisplayProps) {
  return null
}

export function FileEntry({ node, value }: DisplayProps) {
  const fileNode = node as FileNode

  return (
    <EntryShell node={node}>
      {isEmpty(value) || !fileNode.valuePreviewUrl ? (
        <EmptyValue />
      ) : (
        <img
          src={fileNode.valuePreviewUrl}
          alt={node.label}
          className="max-h-40 w-fit rounded-md border object-contain"
        />
      )}
    </EntryShell>
  )
}
