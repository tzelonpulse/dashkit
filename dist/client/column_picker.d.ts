import type { TableColumn } from './types.js';
/**
 * Toolbar picker. Only `.toggleable()` columns are listed. The menu stays
 * open so several columns can be changed together.
 */
export declare function ColumnPicker({ columns, visibility, onVisibleChange, }: {
    columns: readonly TableColumn[];
    visibility: Record<string, boolean>;
    onVisibleChange: (columnKey: string, visible: boolean) => void;
}): import("react").JSX.Element | null;
