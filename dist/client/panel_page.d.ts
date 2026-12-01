import type { ReactNode } from 'react';
import type { NavSchema, PageSchema } from './types.js';
interface PanelPageProps {
    page: PageSchema;
    nav?: NavSchema;
    children?: ReactNode;
}
/**
 * Sidebar, document title, and heading for an app-owned page.
 * The app renders the body. Dashkit does not resolve page content.
 */
export declare function PanelPage({ page, nav, children }: PanelPageProps): import("react").JSX.Element;
export {};
