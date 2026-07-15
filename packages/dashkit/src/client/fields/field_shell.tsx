import type { CSSProperties, ReactNode } from 'react'
import { Label } from '../ui/label.tsx'
import type { FieldNode } from '../types.ts'

interface FieldShellProps {
  node: FieldNode
  error?: string
  children: ReactNode
}

function spanStyle(node: FieldNode): CSSProperties | undefined {
  if (node.span === undefined) return undefined
  return { gridColumn: `span ${node.span} / span ${node.span}` }
}

export function FieldShell({ node, error, children }: FieldShellProps) {
  return (
    <div className="flex flex-col gap-2" style={spanStyle(node)}>
      <Label htmlFor={node.key}>
        {node.label}
        {node.validation?.required && <span className="text-destructive">*</span>}
      </Label>
      {children}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
