import { Badge } from '../ui/badge'
import type {
  CheckboxListNode,
  DisplayProps,
  FileNode,
  OptionSpec,
  RelationSelectNode,
  SelectNode,
} from '../types'
import { EmptyValue, EntryShell } from './entry_shell'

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

export function BooleanEntry({ node, value }: DisplayProps) {
  return (
    <EntryShell node={node}>
      {isEmpty(value) ? (
        <EmptyValue />
      ) : (
        <Badge variant={value ? 'secondary' : 'outline'}>{value ? 'Yes' : 'No'}</Badge>
      )}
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
