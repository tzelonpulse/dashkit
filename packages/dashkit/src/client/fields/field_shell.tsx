import type { ReactNode } from 'react'
import { cn } from '../lib/utils.js'
import { spanProps } from '../layouts/columns.js'
import { Label } from '../ui/label.js'
import type { FieldNode } from '../types.js'

interface FieldShellProps {
  node: FieldNode
  error?: string
  children: ReactNode
}

export function FieldShell({ node, error, children }: FieldShellProps) {
  const span = spanProps(node.span)

  return (
    <div className={cn('flex flex-col gap-2', span.className)} style={span.style}>
      <Label htmlFor={node.key}>
        {node.label}
        {node.validation?.required && <span className="text-destructive">*</span>}
      </Label>
      {children}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
