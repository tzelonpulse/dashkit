import { Children, useContext, useState } from 'react'
import { DynamicIcon } from 'lucide-react/dynamic.js'
import type { IconName } from 'lucide-react/dynamic.js'
import { Badge } from '../ui/badge.js'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs.js'
import type { LayoutProps, TabsNode } from '../types.js'
import { ActiveTabsContext } from './active_tabs.js'
import { nodeHasErrors } from './tab_state.js'

function selectedKey(node: TabsNode, active: string | undefined, fallback: string): string {
  if (active && node.children.some((tab) => tab.key === active)) return active
  return fallback
}

export function TabsLayout({ node, children, errors }: LayoutProps) {
  const tabsNode = node as TabsNode
  const fallback = tabsNode.children[0]?.key ?? ''
  const context = useContext(ActiveTabsContext)
  const [local, setLocal] = useState(fallback)
  const selected = context
    ? selectedKey(tabsNode, context.active[tabsNode.key], fallback)
    : selectedKey(tabsNode, local, fallback)
  const panels = Children.toArray(children)

  function onValueChange(next: string) {
    if (context) context.setTab(tabsNode.key, next)
    else setLocal(next)
  }

  return (
    <Tabs value={selected} onValueChange={onValueChange}>
      <TabsList>
        {tabsNode.children.map((tab) => (
          <TabsTrigger key={tab.key} value={tab.key}>
            {tab.icon ? (
              <DynamicIcon name={tab.icon as IconName} className="size-4" aria-hidden="true" />
            ) : null}
            {tab.label}
            {tab.badge !== undefined && tab.badge !== '' ? (
              <Badge variant="secondary">{tab.badge}</Badge>
            ) : null}
            {nodeHasErrors(tab, errors) ? (
              <>
                <span
                  data-slot="tab-error"
                  className="size-2 shrink-0 rounded-full bg-destructive"
                  aria-hidden="true"
                />
                <span className="sr-only">This tab has errors</span>
              </>
            ) : null}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabsNode.children.map((tab, index) => (
        <TabsContent
          key={tab.key}
          value={tab.key}
          forceMount
          className="flex flex-col gap-6 data-[state=inactive]:hidden"
        >
          {panels[index]}
        </TabsContent>
      ))}
    </Tabs>
  )
}
