import type { SchemaNode } from '../../schema/types.js';
/**
 * True when this node or a descendant field has an error.
 * Repeater rows use dotted keys (`items.0.title`), so a field matches
 * its own key and any error key that starts with `key.`.
 */
export declare function nodeHasErrors(node: SchemaNode, errors: Record<string, string | undefined>): boolean;
/** First tab of every tabs node, including tabs nested inside other layouts. */
export declare function initialActiveTabs(nodes: readonly SchemaNode[]): Record<string, string>;
/**
 * For each tabs node, keep the active tab when it has errors. Otherwise
 * select the first tab in declared order that has an error. Tabs with no
 * errors stay as they are. Nested tabs are visited too.
 */
export declare function nextActiveTabs(nodes: readonly SchemaNode[], errors: Record<string, string | undefined>, current: Readonly<Record<string, string>>): Record<string, string>;
