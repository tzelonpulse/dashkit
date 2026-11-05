import type { FieldNode, SchemaNode } from '../schema/types.ts'

/** Sections and repeater templates. One walk for every field helper. */
export function collectFields(nodes: readonly SchemaNode[], into: FieldNode[] = []): FieldNode[] {
  for (const node of nodes) {
    if (node.type === 'section') {
      collectFields(node.children, into)
      continue
    }
    into.push(node)
    if (node.type === 'repeater') collectFields(node.template, into)
  }
  return into
}
