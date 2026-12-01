import type { ActionSpec } from '../types.js';
interface ActionBarProps {
    actions: ActionSpec[];
    recordId: string | number | null;
    /** Record page redirects; a table refreshes in place. */
    context: 'record' | 'table';
    /** Row actions: a 403 means the table is stale and should reload. */
    onForbidden?: () => void | Promise<void>;
    /** Successful table refresh. Embedded tables reload only themselves. */
    onRefresh?: () => void | Promise<void>;
    /** Action name → policy message. Those buttons render disabled. */
    disabledActions?: Record<string, string>;
}
export declare function ActionBar({ actions, recordId, context, onForbidden, onRefresh, disabledActions, }: ActionBarProps): import("react").JSX.Element | null;
export {};
