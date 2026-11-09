import type { ApplicationService } from '@adonisjs/core/types'
import { handleDashboard } from '../controllers/dashboard_handlers.ts'
import {
  handleAction,
  handleActionForm,
  handleCreate,
  handleDestroy,
  handleEdit,
  handleFile,
  handleIndex,
  handleFilterRelationOptions,
  handleRelationOptions,
  handleShow,
  handleStore,
  handleUpdate,
  handleUpload,
  handleUploadPreview,
} from '../controllers/handlers.ts'
import {
  handleAttachOptions,
  handleRelationAction,
  handleRelationActionForm,
  handleRelationCreate,
  handleRelationDestroy,
  handleRelationEdit,
  handleRelationShow,
  handleRelationStore,
  handleRelationUpdate,
} from '../controllers/relation_handlers.ts'
import { DashkitRegistry } from '../registry.ts'
import { UploadService } from '../uploads/upload_service.ts'

export interface DashkitRouterOptions {
  /** URL prefix for all dashkit routes. Defaults to "/admin". */
  prefix?: string
  /** Panel title shown in the navigation. Defaults to "Admin". */
  brand?: string
  /** Middleware stack applied to the whole dashkit route group */
  middleware?: unknown
}

declare module '@adonisjs/core/types' {
  interface ContainerBindings {
    'dashkit.registry': DashkitRegistry
    'dashkit.uploads': UploadService
  }
}

declare module '@adonisjs/core/http' {
  interface Router {
    dashkit(options?: DashkitRouterOptions): unknown
  }
}

const UPLOAD_TTL_MS = 24 * 60 * 60 * 1000

export default class DashkitProvider {
  constructor(protected app: ApplicationService) {}

  register() {
    this.app.container.singleton('dashkit.registry', () => new DashkitRegistry())
    this.app.container.singleton(
      'dashkit.uploads',
      () =>
        new UploadService({
          tmpDir: this.app.tmpPath('dashkit_uploads'),
          permanentDir: this.app.makePath('storage/uploads'),
          ttlMs: UPLOAD_TTL_MS,
        })
    )
  }

  async boot() {
    const registry = await this.app.container.make('dashkit.registry')
    const uploads = await this.app.container.make('dashkit.uploads')
    const { Router } = await import('@adonisjs/core/http')

    Router.macro('dashkit', function (this: InstanceType<typeof Router>, options: DashkitRouterOptions = {}) {
      const prefix = options.prefix ?? '/admin'
      registry.prefix = prefix
      if (options.brand) registry.brand = options.brand

      const group = this.group(() => {
        // static segments register before "/:resource" so they never match
        // as a resource name. "/" is the dashboard and must not be a resource.
        this.get('/', (ctx) => handleDashboard(ctx, registry)).as('dashkit.dashboard')
        this.post('/uploads', (ctx) => handleUpload(ctx, uploads)).as('dashkit.upload')
        this.get('/uploads/:token/preview', (ctx) => handleUploadPreview(ctx, uploads)).as(
          'dashkit.uploadPreview'
        )
        this.get('/files/*', (ctx) => handleFile(ctx, uploads)).as('dashkit.file')

        this.get('/:resource', (ctx) => handleIndex(ctx, registry)).as('dashkit.index')
        // Static segments under "/:resource" register before "/:id".
        // "/create", "/rel/*", "/filter-rel/*", and "/actions/*" must not
        // be captured as a record id. GET and POST "/actions/:name" sit
        // together; the form route is the one with a fourth segment.
        this.get('/:resource/create', (ctx) => handleCreate(ctx, registry)).as('dashkit.create')
        this.get('/:resource/rel/:field', (ctx) => handleRelationOptions(ctx, registry)).as(
          'dashkit.relationOptions'
        )
        this.get('/:resource/filter-rel/:key', (ctx) => handleFilterRelationOptions(ctx, registry)).as(
          'dashkit.filterRelationOptions'
        )
        this.get('/:resource/actions/:name/form', (ctx) => handleActionForm(ctx, registry)).as(
          'dashkit.actionForm'
        )
        this.post('/:resource/actions/:name', (ctx) => handleAction(ctx, registry)).as(
          'dashkit.action'
        )
        this.post('/:resource', (ctx) => handleStore(ctx, registry, uploads)).as('dashkit.store')

        // Relation managers. Static "relations", "attach-options", "actions",
        // and "create" register before :childId.
        this.get('/:resource/:id/relations/:name/attach-options', (ctx) =>
          handleAttachOptions(ctx, registry)
        ).as('dashkit.relationAttachOptions')
        this.get('/:resource/:id/relations/:name/actions/:action/form', (ctx) =>
          handleRelationActionForm(ctx, registry)
        ).as('dashkit.relationActionForm')
        this.post('/:resource/:id/relations/:name/actions/:action', (ctx) =>
          handleRelationAction(ctx, registry)
        ).as('dashkit.relationAction')
        this.get('/:resource/:id/relations/:name/create', (ctx) =>
          handleRelationCreate(ctx, registry)
        ).as('dashkit.relationCreate')
        this.post('/:resource/:id/relations/:name', (ctx) =>
          handleRelationStore(ctx, registry, uploads)
        ).as('dashkit.relationStore')
        this.get('/:resource/:id/relations/:name/:childId/edit', (ctx) =>
          handleRelationEdit(ctx, registry)
        ).as('dashkit.relationEdit')
        this.put('/:resource/:id/relations/:name/:childId', (ctx) =>
          handleRelationUpdate(ctx, registry, uploads)
        ).as('dashkit.relationUpdate')
        this.delete('/:resource/:id/relations/:name/:childId', (ctx) =>
          handleRelationDestroy(ctx, registry)
        ).as('dashkit.relationDestroy')
        this.get('/:resource/:id/relations/:name/:childId', (ctx) =>
          handleRelationShow(ctx, registry)
        ).as('dashkit.relationShow')

        this.get('/:resource/:id', (ctx) => handleShow(ctx, registry)).as('dashkit.show')
        this.get('/:resource/:id/edit', (ctx) => handleEdit(ctx, registry)).as('dashkit.edit')
        this.put('/:resource/:id', (ctx) => handleUpdate(ctx, registry, uploads)).as(
          'dashkit.update'
        )
        this.delete('/:resource/:id', (ctx) => handleDestroy(ctx, registry)).as('dashkit.destroy')
      }).prefix(prefix)

      if (options.middleware) {
        group.use(options.middleware as Parameters<typeof group.use>[0])
      }

      return group
    })
  }
}
