import type { DisplayRegistry, FieldRegistry, LayoutRegistry, NodeResolverProps } from './types.js';
/**
 * The whole client contract: one entry per field type, one per layout type.
 * Adding a field type = one server descriptor + one entry here.
 */
export declare const FIELD_REGISTRY: FieldRegistry;
export declare const LAYOUT_REGISTRY: LayoutRegistry;
/** Read-only entries for the view page (infolist) — one per field type */
export declare const DISPLAY_REGISTRY: DisplayRegistry;
export declare function NodeResolver({ node, values, errors, disabled, display, onChange, }: NodeResolverProps): import("react").JSX.Element | null;
