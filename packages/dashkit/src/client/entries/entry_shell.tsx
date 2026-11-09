import type { CSSProperties, ReactNode } from 'react'
import type { FieldNode } from '../types.js'

interface EntryShellProps {
  node: FieldNode
  children: ReactNode
}

function spanStyle(node: FieldNode): CSSProperties | undefined {
  if (node.span === undefined) return undefined
  return { gridColumn: `span ${node.span} / span ${node.span}` }
}

/** Read-only entry chrome: muted label above the formatted value. */
export function EntryShell({ node, children }: EntryShellProps) {
  return (
    <div className="flex flex-col gap-1" style={spanStyle(node)}>
      <p className="text-sm text-muted-foreground">{node.label}</p>
      <div className="text-sm">{children}</div>
    </div>
  )
}

/** Shared empty-value presentation across entries */
export function EmptyValue() {
  return <span className="text-muted-foreground">—</span>
}
