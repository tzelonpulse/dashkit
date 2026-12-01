import type { ReactNode } from 'react';
import type { FieldNode } from '../types.js';
interface FieldShellProps {
    node: FieldNode;
    error?: string;
    children: ReactNode;
}
export declare function FieldShell({ node, error, children }: FieldShellProps): import("react").JSX.Element;
export {};
