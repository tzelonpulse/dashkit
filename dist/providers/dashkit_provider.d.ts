import type { ApplicationService } from '@adonisjs/core/types';
import { DashkitRegistry } from '../registry.ts';
import { UploadService } from '../uploads/upload_service.ts';
export interface DashkitRouterOptions {
    /** URL prefix for all dashkit routes. Defaults to "/admin". */
    prefix?: string;
    /** Panel title shown in the navigation. Defaults to "Admin". */
    brand?: string;
    /** Middleware stack applied to the whole dashkit route group */
    middleware?: unknown;
}
declare module '@adonisjs/core/types' {
    interface ContainerBindings {
        'dashkit.registry': DashkitRegistry;
        'dashkit.uploads': UploadService;
    }
}
declare module '@adonisjs/core/http' {
    interface Router {
        dashkit(options?: DashkitRouterOptions): unknown;
    }
}
export default class DashkitProvider {
    protected app: ApplicationService;
    constructor(app: ApplicationService);
    register(): void;
    boot(): Promise<void>;
}
