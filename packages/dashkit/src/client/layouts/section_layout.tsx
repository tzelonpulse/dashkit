import type { CSSProperties } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card.tsx'
import type { LayoutProps, SectionNode } from '../types.ts'

function columnsStyle(node: SectionNode): CSSProperties {
  return { gridTemplateColumns: `repeat(${node.columns ?? 1}, minmax(0, 1fr))` }
}

export function SectionLayout({ node, children }: LayoutProps) {
  const sectionNode = node as SectionNode

  return (
    <Card>
      <CardHeader>
        <CardTitle>{sectionNode.label}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-6" style={columnsStyle(sectionNode)}>
        {children}
      </CardContent>
    </Card>
  )
}
