/** Depth-first lookup by node key. Layouts and repeater templates both count. */
export function findSchemaNode(nodes: unknown, key: string): any {
  if (!Array.isArray(nodes)) return undefined
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue
    const record = node as { key?: string; children?: unknown; template?: unknown }
    if (record.key === key) return node
    const found = findSchemaNode(record.children, key) ?? findSchemaNode(record.template, key)
    if (found) return found
  }
  return undefined
}
