import type { SchemaNode, TabsNode } from '../../schema/types.js'

/**
 * True when this node or a descendant field has an error.
 * Repeater rows use dotted keys (`items.0.title`), so a field matches
 * its own key and any error key that starts with `key.`.
 */
export function nodeHasErrors(
  node: SchemaNode,
  errors: Record<string, string | undefined>
): boolean {
  if ('children' in node) return node.children.some((child) => nodeHasErrors(child, errors))
  return keyHasError(node.key, errors)
}

function keyHasError(key: string, errors: Record<string, string | undefined>): boolean {
  if (errors[key]) return true
  const prefix = `${key}.`
  for (const errorKey of Object.keys(errors)) {
    if (errorKey.startsWith(prefix) && errors[errorKey]) return true
  }
  return false
}

/** First tab of every tabs node, including tabs nested inside other layouts. */
export function initialActiveTabs(nodes: readonly SchemaNode[]): Record<string, string> {
  const active: Record<string, string> = {}
  visitLayouts(nodes, (tabs) => {
    const first = tabs.children[0]
    if (first) active[tabs.key] = first.key
  })
  return active
}

/**
 * For each tabs node, keep the active tab when it has errors. Otherwise
 * select the first tab in declared order that has an error. Tabs with no
 * errors stay as they are. Nested tabs are visited too.
 */
export function nextActiveTabs(
  nodes: readonly SchemaNode[],
  errors: Record<string, string | undefined>,
  current: Readonly<Record<string, string>>
): Record<string, string> {
  const next: Record<string, string> = { ...current }
  let changed = false

  visitLayouts(nodes, (tabs) => {
    const activeKey = next[tabs.key]
    const activeTab = tabs.children.find((tab) => tab.key === activeKey)
    if (activeTab && nodeHasErrors(activeTab, errors)) return
    const first = tabs.children.find((tab) => nodeHasErrors(tab, errors))
    if (!first || first.key === activeKey) return
    next[tabs.key] = first.key
    changed = true
  })

  return changed ? next : current
}

function visitLayouts(nodes: readonly SchemaNode[], onTabs: (tabs: TabsNode) => void): void {
  for (const node of nodes) {
    if (node.type === 'tabs') {
      onTabs(node)
      for (const tab of node.children) visitLayouts(tab.children, onTabs)
      continue
    }
    if ('children' in node) visitLayouts(node.children, onTabs)
  }
}
