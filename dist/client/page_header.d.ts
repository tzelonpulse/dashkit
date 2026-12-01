import type { ReactNode } from 'react';
/**
 * The page title region. One component owns `data-slot="header"`.
 * It is a div: a host `header` element rule must not reach it.
 */
export declare function PageHeader({ title, description, actions, className, }: {
    title: string;
    description?: string | null;
    actions?: ReactNode;
    className?: string;
}): import("react").JSX.Element;
