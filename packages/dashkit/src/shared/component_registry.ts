export type RegistryKind = 'field' | 'column' | 'entry'

const maps: Record<RegistryKind, Map<string, object>> = {
  field: new Map(),
  column: new Map(),
  entry: new Map(),
}

/**
 * One map per kind. The same component registered again is a no-op so a
 * startup module can be evaluated twice. A different component under the
 * same name is a mistake and throws.
 */
export function registerComponents(
  kind: RegistryKind,
  components: Record<string, object> | undefined
): void {
  if (!components) return
  const map = maps[kind]
  for (const [name, component] of Object.entries(components)) {
    const existing = map.get(name)
    if (existing === undefined) {
      map.set(name, component)
      continue
    }
    if (existing === component) continue
    throw new Error(
      `dashkit ${kind} "${name}" is already registered with a different component.`
    )
  }
}

export function resolveComponent(kind: RegistryKind, name: string): object | undefined {
  return maps[kind].get(name)
}
