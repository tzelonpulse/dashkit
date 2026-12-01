import type { FieldNode, SchemaNode } from '../schema/types.ts';
/** Layouts and repeater templates. One walk for every field helper. */
export declare function collectFields(nodes: readonly SchemaNode[], into?: FieldNode[]): FieldNode[];
