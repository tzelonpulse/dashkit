import type { HttpContext } from '@adonisjs/core/http';
import type { ResourceDefinition } from '../define_resource.ts';
import type { DashkitRegistry } from '../registry.ts';
import type { RelationSchema } from '../schema/relation_types.ts';
import type { UploadService } from '../uploads/upload_service.ts';
/** Child tables for an owner page. Undefined when the resource declares none. */
export declare function ownerRelations(ctx: HttpContext, registry: DashkitRegistry, resource: ResourceDefinition<any>, ownerId: string | number, page: 'edit' | 'view', owner: unknown): Promise<RelationSchema | undefined>;
export declare function handleRelationCreate(ctx: HttpContext, registry: DashkitRegistry): Promise<unknown>;
export declare function handleRelationStore(ctx: HttpContext, registry: DashkitRegistry, uploads: UploadService): Promise<void>;
export declare function handleRelationShow(ctx: HttpContext, registry: DashkitRegistry): Promise<unknown>;
export declare function handleRelationEdit(ctx: HttpContext, registry: DashkitRegistry): Promise<unknown>;
export declare function handleRelationUpdate(ctx: HttpContext, registry: DashkitRegistry, uploads: UploadService): Promise<void>;
export declare function handleRelationDestroy(ctx: HttpContext, registry: DashkitRegistry): Promise<void>;
/** GET …/relations/:name/attach-options?q= — unattached rows only. */
export declare function handleAttachOptions(ctx: HttpContext, registry: DashkitRegistry): Promise<void>;
/** POST …/relations/:name/actions/:action — flash and redirect, same as handleAction. */
export declare function handleRelationAction(ctx: HttpContext, registry: DashkitRegistry): Promise<void>;
/** GET …/relations/:name/actions/:action/form — the attach modal. */
export declare function handleRelationActionForm(ctx: HttpContext, registry: DashkitRegistry): Promise<void>;
