import type { ReactNode } from 'react';
import type { NavSchema } from './types.js';
interface AdminShellProps {
    nav?: NavSchema;
    children: ReactNode;
}
/**
 * The panel chrome: sidebar built from the server-computed NavSchema.
 * The shell root renders with or without nav, so portaled content and
 * bare borders stay inside `data-dashkit` either way. Page titles use
 * `PageHeader` (`data-slot="header"`) inside the content slot.
 */
export declare function AdminShell({ nav, children }: AdminShellProps): import("react").JSX.Element;
export {};
