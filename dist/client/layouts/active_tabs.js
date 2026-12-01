import { createContext, useState } from 'react';
import { initialActiveTabs, nextActiveTabs } from './tab_state.js';
export const ActiveTabsContext = createContext(null);
/**
 * Page-level tab map. The edit page remounts only when the submit URL
 * changes, so this state survives a reactive schema reload.
 */
export function useTabsState(layout) {
    const [active, setActive] = useState(() => initialActiveTabs(layout));
    return {
        active,
        setTab(tabsKey, tabKey) {
            setActive((current) => {
                if (current[tabsKey] === tabKey)
                    return current;
                return { ...current, [tabsKey]: tabKey };
            });
        },
        onErrors(errors) {
            setActive((current) => nextActiveTabs(layout, errors, current));
        },
    };
}
