import type { ColumnColorName } from '../../schema/table_types.js';
/**
 * The one map from a column color name to a Badge variant.
 * `gray` uses `secondary` — the variant badge columns render today — and
 * unmapped values use that same variant so existing badges do not change.
 */
export declare const columnColorBadgeVariant: {
    readonly gray: "secondary";
    readonly primary: "default";
    readonly success: "success";
    readonly warning: "warning";
    readonly danger: "destructive";
    readonly info: "info";
};
export declare const UNMAPPED_BADGE_VARIANT: "secondary";
export declare function isNamedColumnColor(color: string): color is ColumnColorName;
/** Background is the hex. Text is whichever of white and near-black has the higher WCAG contrast. */
export declare function hexBadgeStyle(hex: string): {
    backgroundColor: string;
    color: string;
};
/** Icon hex is the text color itself. There is no contrast fallback. */
export declare function hexTextStyle(hex: string): {
    color: string;
};
export declare const columnColorClassName: Record<ColumnColorName, string>;
