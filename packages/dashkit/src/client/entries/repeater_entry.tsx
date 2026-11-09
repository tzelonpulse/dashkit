import { Card, CardContent, CardHeader, CardTitle } from '../ui/card.js'
import { NodeResolver } from '../resolver.js'
import type { DisplayProps, RepeaterNode } from '../types.js'
import { EmptyValue, EntryShell } from './entry_shell.js'

type Row = Record<string, unknown>

function rowTitle(node: RepeaterNode, row: Row, index: number): string {
  const labelled = node.itemLabel && row[node.itemLabel.field]
  if (labelled) return String(labelled)
  return `${node.itemLabel?.fallback ?? 'Item'} ${index + 1}`
}

/** Rows rendered as read-only cards of entries — same template, display mode */
export function RepeaterEntry({ node, value }: DisplayProps) {
  const repeaterNode = node as RepeaterNode
  const rows = (value as Row[] | null) ?? []

  if (rows.length === 0) {
    return (
      <EntryShell node={node}>
        <EmptyValue />
      </EntryShell>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{repeaterNode.label}</p>
      {rows.map((row, index) => (
        <Card key={index} className="gap-3 py-4">
          <CardHeader className="px-4">
            <CardTitle className="text-sm">{rowTitle(repeaterNode, row, index)}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 px-4">
            {repeaterNode.template.map((child) => (
              <NodeResolver
                key={child.key}
                node={child}
                values={row}
                errors={{}}
                display
                onChange={() => {}}
              />
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
