import type { ApplicationService } from '@adonisjs/core/types'
import { handleEdit, handleUpdate } from '../controllers/handlers.ts'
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
        this.get('/:resource/:id/edit', (ctx) => handleEdit(ctx, registry)).as('dashkit.edit')
        this.put('/:resource/:id', (ctx) => handleUpdate(ctx, registry)).as('dashkit.update')
      }).prefix(prefix)

      if (options.middleware) {
        group.use(options.middleware as Parameters<typeof group.use>[0])
      }

      return group
    })
  }
}
