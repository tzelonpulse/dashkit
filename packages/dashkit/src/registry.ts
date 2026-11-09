import type { ResourceDefinition } from './define_resource.ts'
import { bindPage, type PageDefinition } from './define_page.ts'
import { assertUniqueWidgetKeys, type WidgetDef } from './widgets.ts'

const RESERVED_SLUGS = new Set(['uploads', 'files'])

function taken(kind: 'resource' | 'page', name: string): string {
  return `${kind} "${name}" is already registered`
}

export class DashkitRegistry {
  #resources = new Map<string, ResourceDefinition<any>>()
  #pages = new Map<string, PageDefinition>()
  #dashboard: { widgets: readonly WidgetDef[] } | undefined
  #order = 0

  /** URL prefix dashkit routes are mounted under; set by router.dashkit() */
  prefix = '/admin'

  /** Panel title shown in the nav; set by router.dashkit() */
  brand = 'Admin'

  register(entries: Array<ResourceDefinition<any> | PageDefinition>): void {
    for (const entry of entries) {
      if (entry.kind === 'page') this.#addPage(entry)
      else this.#addResource(entry)
    }
  }

  #addResource(resource: ResourceDefinition<any>): void {
    const name = resource.name
    if (this.#resources.has(name)) {
      throw new Error(
        `Dashkit: cannot register resource "${name}" because ${taken('resource', name)}.`
      )
    }
    if (this.#pages.has(name)) {
      throw new Error(
        `Dashkit: cannot register resource "${name}" because ${taken('page', name)}.`
      )
    }
    resource.registrationIndex = this.#order++
    this.#resources.set(name, resource)
  }

  #addPage(page: PageDefinition): void {
    const slug = page.slug
    if (RESERVED_SLUGS.has(slug)) {
      throw new Error(`Dashkit: cannot register page "${slug}" because "${slug}" is reserved.`)
    }
    if (this.#pages.has(slug)) {
      throw new Error(`Dashkit: cannot register page "${slug}" because ${taken('page', slug)}.`)
    }
    if (this.#resources.has(slug)) {
      throw new Error(
        `Dashkit: cannot register page "${slug}" because ${taken('resource', slug)}.`
      )
    }
    page.registrationIndex = this.#order++
    bindPage(page, this)
    this.#pages.set(slug, page)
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

  all(): ResourceDefinition<any>[] {
    return [...this.#resources.values()]
  }

  /** `undefined` when no page uses this slug. */
  page(slug: string): PageDefinition | undefined {
    return this.#pages.get(slug)
  }

  pages(): PageDefinition[] {
    return [...this.#pages.values()]
  }

  /**
   * The one panel dashboard. A second call throws. It does not take a
   * registration index: the nav item is pinned, not sorted.
   */
  dashboard(widgets: readonly WidgetDef[]): void {
    if (this.#dashboard) {
      throw new Error('Dashkit: a dashboard is already registered.')
    }
    assertUniqueWidgetKeys(widgets)
    this.#dashboard = { widgets: [...widgets] }
  }

  /** `undefined` when `dashboard()` has not been called. */
  registeredDashboard(): { widgets: readonly WidgetDef[] } | undefined {
    return this.#dashboard
  }

  /**
   * Drops the registered dashboard so a later `dashboard()` can replace it,
   * and so `GET :prefix` falls back to the first visible nav item.
   */
  clearDashboard(): void {
    this.#dashboard = undefined
  }
}
