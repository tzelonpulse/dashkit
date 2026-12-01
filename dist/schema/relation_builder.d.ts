import type { HttpContext } from '@adonisjs/core/http';
import type { AccessFn, AccessResult, ResourceAbility } from '../authorization.ts';
import type { DataSource } from '../data_source/types.ts';
import type { ResourceDefinition } from '../define_resource.ts';
import type { RelationDef } from '../relations.ts';
import type { RelationQuery, RelationSchema } from './relation_types.ts';
export interface BuildRelationsOptions {
    definitions: RelationDef[];
    /** Null when the named resource is not registered */
    resolve: (name: string) => ResourceDefinition<any> | null;
    ownerId: string | number;
    /**
     * The owner's source. Required for belongsToMany: `manyToMany()` lives
     * there, not on the related resource.
     */
    ownerSource?: DataSource<any>;
    /** Owner record URL without a page, e.g. "/admin/posts/7" */
    ownerBase: string;
    /** Page the embedded table visits, e.g. "/admin/posts/7/edit" */
    pageUrl: string;
    prefix: string;
    /** ?relation= — falls back to the first visible manager. Matched on `def.name`. */
    active: string | null;
    query: RelationQuery;
    /** View pages hide create, edit, and row actions */
    readOnly: boolean;
    can: (resource: ResourceDefinition<any>, ability: ResourceAbility, record?: unknown) => Promise<boolean> | boolean;
    /** Same check as `can`, with the denial message. Handlers pass `accessFor`. */
    access?: (resource: ResourceDefinition<any>, ability: ResourceAbility, record?: unknown) => Promise<AccessResult> | AccessResult;
    /**
     * Parent attach/detach check. `record` is the related row for detach
     * and is ignored for attach. Absent allows those abilities.
     */
    relationAccess?: AccessFn;
    /** Passed through to the child table so `.visible()` / `.hidden()` see the request. */
    http?: HttpContext;
}
/**
 * Compile an owner's relation managers. The active one becomes a TableSchema
 * scoped to the owner; the rest are tabs with a count badge. A child the
 * current user cannot viewAny is left out entirely. Badges use `count()`
 * (one query) and fall back to `list` when the source has no count.
 */
export declare function buildRelations(options: BuildRelationsOptions): Promise<RelationSchema | undefined>;
