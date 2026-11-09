import { cn } from '../lib/utils.js'
import type { FieldsetNode, LayoutProps } from '../types.js'
import { GRID_COLUMN_CLASS, columnVariables } from './columns.js'

export function FieldsetLayout({ node, children }: LayoutProps) {
  const fieldsetNode = node as FieldsetNode
  const columns = fieldsetNode.columns

  return (
    <fieldset data-slot="fieldset" className="min-w-0 rounded-lg border px-4 pb-4">
      <legend className="px-1 text-sm font-medium">{fieldsetNode.label}</legend>
      <div
        className={cn(
          'gap-6',
          columns === undefined ? 'flex flex-col' : cn('grid', GRID_COLUMN_CLASS)
        )}
        style={columns === undefined ? undefined : columnVariables(columns)}
      >
        {children}
      </div>
    </fieldset>
  )
}
