import type { FormSchema, SchemaNode } from '../schema/types.js'

/** Initial form state: every field's server-serialized value, keyed by field key. */
export function collectValues(schema: FormSchema): Record<string, unknown> {
  const values: Record<string, unknown> = {}

  function walk(nodes: SchemaNode[]) {
    for (const node of nodes) {
      if ('children' in node) {
        walk(node.children)
      } else {
        values[node.key] = node.value
      }
    }
  }

  walk(schema.layout)
  return values
}
