import type { ApplicationService } from '@adonisjs/core/types'
import {
  handleAction,
  handleCreate,
  handleDestroy,
  handleEdit,
  handleIndex,
  handleRelationOptions,
  handleShow,
  handleStore,
  handleUpdate,
} from '../controllers/handlers.ts'
import { DashkitRegistry } from '../registry.ts'

export interface DashkitRouterOptions {
  /** URL prefix for all dashkit routes. Defaults to "/admin". */
  prefix?: string
  /** Middleware stack applied to the whole dashkit route group */
  middleware?: unknown
}

declare module '@adonisjs/core/types' {
  interface ContainerBindings {
    'dashkit.registry': DashkitRegistry
  }
}

declare module '@adonisjs/core/http' {
  interface Router {
    dashkit(options?: DashkitRouterOptions): unknown
  }
}

export default class DashkitProvider {
  constructor(protected app: ApplicationService) {}

  register() {
    this.app.container.singleton('dashkit.registry', () => new DashkitRegistry())
  }

  async boot() {
    const registry = await this.app.container.make('dashkit.registry')
    const { Router } = await import('@adonisjs/core/http')

    Router.macro('dashkit', function (this: InstanceType<typeof Router>, options: DashkitRouterOptions = {}) {
      const prefix = options.prefix ?? '/admin'
      registry.prefix = prefix

      const group = this.group(() => {
        this.get('/:resource', (ctx) => handleIndex(ctx, registry)).as('dashkit.index')
        // "/create" and "/rel/*" must register before "/:id" routes
        this.get('/:resource/create', (ctx) => handleCreate(ctx, registry)).as('dashkit.create')
        this.get('/:resource/rel/:field', (ctx) => handleRelationOptions(ctx, registry)).as(
          'dashkit.relationOptions'
        )
        this.post('/:resource/actions/:name', (ctx) => handleAction(ctx, registry)).as(
          'dashkit.action'
        )
        this.post('/:resource', (ctx) => handleStore(ctx, registry)).as('dashkit.store')
        this.get('/:resource/:id', (ctx) => handleShow(ctx, registry)).as('dashkit.show')
        this.get('/:resource/:id/edit', (ctx) => handleEdit(ctx, registry)).as('dashkit.edit')
        this.put('/:resource/:id', (ctx) => handleUpdate(ctx, registry)).as('dashkit.update')
        this.delete('/:resource/:id', (ctx) => handleDestroy(ctx, registry)).as('dashkit.destroy')
      }).prefix(prefix)

      if (options.middleware) {
        group.use(options.middleware as Parameters<typeof group.use>[0])
      }

      return group
    })
  }
}
