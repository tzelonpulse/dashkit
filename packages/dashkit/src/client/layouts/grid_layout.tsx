import { cn } from '../lib/utils.js'
import type { GridNode, LayoutProps } from '../types.js'
import { GRID_COLUMN_CLASS, columnVariables } from './columns.js'

export function GridLayout({ node, children }: LayoutProps) {
  const gridNode = node as GridNode

  return (
    <div
      data-slot="grid"
      className={cn('grid gap-6', GRID_COLUMN_CLASS)}
      style={columnVariables(gridNode.columns)}
    >
      {children}
    </div>
  )
}
