import type { ReactNode } from 'react';
import type { FieldNode } from '../types.js';
interface EntryShellProps {
    node: FieldNode;
    children: ReactNode;
}
/** Read-only entry chrome: muted label above the formatted value. */
export declare function EntryShell({ node, children }: EntryShellProps): import("react").JSX.Element;
/** Shared empty-value presentation across entries */
export declare function EmptyValue(): import("react").JSX.Element;
export {};
