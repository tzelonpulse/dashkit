import { type VisibilityColumn } from '#shared/column_visibility';
/**
 * The one owner of column visibility. The server snapshot is the column
 * defaults, so hydration does not read storage. A later client snapshot
 * applies the stored map.
 */
export declare function useColumnVisibility(panelPrefix: string, resourceSlug: string, columns: readonly VisibilityColumn[]): {
    visibility: Record<string, boolean>;
    setVisible: (columnKey: string, visible: boolean) => void;
};
