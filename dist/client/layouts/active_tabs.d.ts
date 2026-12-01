import type { SchemaNode } from '../../schema/types.js';
export interface ActiveTabsValue {
    active: Readonly<Record<string, string>>;
    setTab: (tabsKey: string, tabKey: string) => void;
}
export declare const ActiveTabsContext: import("react").Context<ActiveTabsValue | null>;
/**
 * Page-level tab map. The edit page remounts only when the submit URL
 * changes, so this state survives a reactive schema reload.
 */
export declare function useTabsState(layout: readonly SchemaNode[]): {
    active: Record<string, string>;
    setTab(tabsKey: string, tabKey: string): void;
    onErrors(errors: Record<string, string | undefined>): void;
};
