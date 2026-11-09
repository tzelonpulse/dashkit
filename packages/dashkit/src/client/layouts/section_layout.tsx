import { Card, CardContent, CardHeader, CardTitle } from '../ui/card.js'
import { cn } from '../lib/utils.js'
import type { LayoutProps, SectionNode } from '../types.js'
import { GRID_COLUMN_CLASS, columnVariables } from './columns.js'

export function SectionLayout({ node, children }: LayoutProps) {
  const sectionNode = node as SectionNode

  return (
    <Card>
      <CardHeader>
        <CardTitle>{sectionNode.label}</CardTitle>
      </CardHeader>
      <CardContent
        className={cn('grid gap-6', GRID_COLUMN_CLASS)}
        style={columnVariables(sectionNode.columns)}
      >
        {children}
      </CardContent>
    </Card>
  )
}
