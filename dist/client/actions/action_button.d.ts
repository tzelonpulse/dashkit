import type { ActionSpec } from '../types.js';
interface ActionButtonProps {
    action: ActionSpec;
    recordId?: string | number | null;
    /** for bulk actions — POSTs { recordIds } instead of { recordId } */
    recordIds?: Array<string | number>;
    /**
     * Where the button is. A record-page delete redirects to the index.
     * Every other action redirects back to the page that posted.
     */
    context: 'record' | 'table';
    /** called after a successful run (e.g. clear the table selection) */
    onDone?: () => void;
    /** Table refresh after the redirect. Embedded tables reload only themselves. */
    onRefresh?: () => void | Promise<void>;
    /** 403 or 404 while loading a lazy form — the table permissions are stale */
    onForbidden?: () => void | Promise<void>;
    /** Policy denial message. The button stays focusable and does not run. */
    disabledReason?: string;
}
export declare function ActionButton(props: ActionButtonProps): import("react").JSX.Element;
export {};
