import type { HttpContext } from '@adonisjs/core/http';
import type { DashkitRegistry } from '../registry.ts';
import type { UploadService } from '../uploads/upload_service.ts';
/** POST :prefix/uploads — out-of-band multipart; the form only ever sees the token */
export declare function handleUpload(ctx: HttpContext, uploads: UploadService): Promise<void>;
/** GET :prefix/uploads/:token/preview — stream a temp upload back */
export declare function handleUploadPreview(ctx: HttpContext, uploads: UploadService): Promise<void>;
/** GET :prefix/files/* — serve a promoted file by its permanent key */
export declare function handleFile(ctx: HttpContext, uploads: UploadService): Promise<void>;
/**
 * POST :prefix/:resource/actions/:name — an Inertia endpoint.
 * Authorize first, then Vine. A validation failure is Adonis's own
 * redirect: errors land in the session and the Inertia error bag.
 * Success, denial, cancel, and an unknown record flash a toast and redirect.
 */
export declare function handleAction(ctx: HttpContext, registry: DashkitRegistry): Promise<void>;
/**
 * GET :prefix/:resource/actions/:name/form?recordId=
 * The same nodes the record page embeds, for one row's modal.
 * Registered beside the POST action route, before any `/:id` route.
 */
export declare function handleActionForm(ctx: HttpContext, registry: DashkitRegistry): Promise<void>;
export declare function handleRelationOptions(ctx: HttpContext, registry: DashkitRegistry): Promise<void>;
/** Options for one relation filter, using that filter's scope and label. */
export declare function handleFilterRelationOptions(ctx: HttpContext, registry: DashkitRegistry): Promise<void>;
export declare function handleIndex(ctx: HttpContext, registry: DashkitRegistry): Promise<unknown>;
export declare function handleCreate(ctx: HttpContext, registry: DashkitRegistry): Promise<unknown>;
export declare function handleStore(ctx: HttpContext, registry: DashkitRegistry, uploads: UploadService): Promise<void>;
export declare function handleShow(ctx: HttpContext, registry: DashkitRegistry): Promise<unknown>;
export declare function handleDestroy(ctx: HttpContext, registry: DashkitRegistry): Promise<void>;
export declare function handleEdit(ctx: HttpContext, registry: DashkitRegistry): Promise<unknown>;
export declare function handleUpdate(ctx: HttpContext, registry: DashkitRegistry, uploads: UploadService): Promise<void>;
