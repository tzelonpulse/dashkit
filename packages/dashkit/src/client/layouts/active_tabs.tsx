import { createContext, useState } from 'react'
import type { SchemaNode } from '../../schema/types.js'
import { initialActiveTabs, nextActiveTabs } from './tab_state.js'

export interface ActiveTabsValue {
  active: Readonly<Record<string, string>>
  setTab: (tabsKey: string, tabKey: string) => void
}

export const ActiveTabsContext = createContext<ActiveTabsValue | null>(null)

/**
 * Page-level tab map. The edit page remounts only when the submit URL
 * changes, so this state survives a reactive schema reload.
 */
export function useTabsState(layout: readonly SchemaNode[]) {
  const [active, setActive] = useState(() => initialActiveTabs(layout))

  return {
    active,
    setTab(tabsKey: string, tabKey: string) {
      setActive((current) => {
        if (current[tabsKey] === tabKey) return current
        return { ...current, [tabsKey]: tabKey }
      })
    },
    onErrors(errors: Record<string, string | undefined>) {
      setActive((current) => nextActiveTabs(layout, errors, current))
    },
  }
}
