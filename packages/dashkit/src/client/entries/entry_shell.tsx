import type { ReactNode } from 'react'
import { cn } from '../lib/utils.js'
import { spanProps } from '../layouts/columns.js'
import type { FieldNode } from '../types.js'

interface EntryShellProps {
  node: FieldNode
  children: ReactNode
}

/** Read-only entry chrome: muted label above the formatted value. */
export function EntryShell({ node, children }: EntryShellProps) {
  const span = spanProps(node.span)

  return (
    <div className={cn('flex flex-col gap-1', span.className)} style={span.style}>
      <p className="text-sm text-muted-foreground">{node.label}</p>
      <div className="text-sm">{children}</div>
    </div>
  )
}

/** Shared empty-value presentation across entries */
export function EmptyValue() {
  return <span className="text-muted-foreground">—</span>
}
