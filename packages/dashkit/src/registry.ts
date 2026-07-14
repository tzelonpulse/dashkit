import type { ResourceDefinition } from './define_resource.ts'

export class DashkitRegistry {
  #resources = new Map<string, ResourceDefinition<any>>()

  /** URL prefix dashkit routes are mounted under; set by router.dashkit() */
  prefix = '/admin'

  register(resources: ResourceDefinition<any>[]): void {
    for (const resource of resources) {
      this.#resources.set(resource.name, resource)
    }
  }

  get(name: string): ResourceDefinition<any> {
    const resource = this.#resources.get(name)
    if (!resource) {
      throw new Error(
        `Dashkit: unknown resource "${name}". Did you register it in your start/dashkit.ts preload file?`
      )
    }
    return resource
  }

  has(name: string): boolean {
    return this.#resources.has(name)
  }
}
