import {
  FieldDef,
  RepeaterDef,
  type FieldsetDef,
  type FormDef,
  type GridDef,
  type SectionDef,
  type TabsDef,
} from '../fields.ts'

type LayoutDef = SectionDef | GridDef | FieldsetDef

/** One counter for every keyless tabs() in a single build. Not written onto the def. */
export interface TabsKeyState {
  index: number
  seen: Set<string>
}

export function createTabsKeyState(): TabsKeyState {
  return { index: 0, seen: new Set() }
}

/**
 * Keyless tabs take the next `tabs-<n>` from one form-wide counter, in
 * declared order. An explicit key is used as given. The def is not mutated.
 */
export function takeTabsKey(def: TabsDef, state: TabsKeyState): string {
  const key = def.key ?? `tabs-${state.index}`
  if (def.key === undefined) state.index += 1
  if (state.seen.has(key)) throw new Error(`duplicate tabs key "${key}"`)
  state.seen.add(key)
  return key
}

/**
 * Assigns default grid keys, then rejects duplicate field keys
 * (repeater templates are their own scope) and duplicate layout keys
 * among siblings. Mutates grid defs that omitted a key. Tabs keys are
 * assigned later, during the build, and are not written back here.
 */
export function prepareFormDefs(defs: FormDef[]): void {
  walk(defs, new Set())
}

function walk(defs: readonly FormDef[], fieldKeys: Set<string>): void {
  const layoutKeys = new Set<string>()
  let grids = 0

  for (const def of defs) {
    if (def instanceof FieldDef) {
      claimField(def.key, fieldKeys)
      continue
    }
    if (def instanceof RepeaterDef) {
      claimField(def.key, fieldKeys)
      walk(def.children, new Set())
      continue
    }
    if (def.kind === 'tabs') {
      walkTabs(def, fieldKeys)
      continue
    }
    claimLayout(assignLayoutKey(def, grids), layoutKeys)
    if (def.kind === 'grid') grids += 1
    walk(def.children, fieldKeys)
  }
}

function walkTabs(def: TabsDef, fieldKeys: Set<string>): void {
  const layoutKeys = new Set<string>()
  for (const tab of def.children) {
    claimLayout(tab.key, layoutKeys)
    walk(tab.children, fieldKeys)
  }
}

function assignLayoutKey(def: LayoutDef, grids: number): string {
  if (def.kind === 'grid') return fillGridKey(def, grids)
  return def.key
}

function fillGridKey(def: GridDef, index: number): string {
  if (def.key !== '') return def.key
  def.key = `grid-${index}`
  return def.key
}

function claimField(key: string, keys: Set<string>): void {
  if (keys.has(key)) throw new Error(`duplicate field key "${key}" in form()`)
  keys.add(key)
}

function claimLayout(key: string, keys: Set<string>): void {
  if (keys.has(key)) throw new Error(`duplicate layout key "${key}" in form()`)
  keys.add(key)
}
