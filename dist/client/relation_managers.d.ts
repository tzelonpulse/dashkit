import type { RelationSchema } from './types.js';
/**
 * Tabs plus the active child table. Switching tabs reloads the relations
 * prop only, so the owner form schema and unsaved values stay put.
 */
export declare function RelationManagers({ relations }: {
    relations: RelationSchema;
}): import("react").JSX.Element;
