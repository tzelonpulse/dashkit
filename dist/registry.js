import { bindPage } from "./define_page.js";
import { assertUniqueWidgetKeys } from "./widgets.js";
const RESERVED_SLUGS = new Set(['uploads', 'files']);
function taken(kind, name) {
    return `${kind} "${name}" is already registered`;
}
export class DashkitRegistry {
    #resources = new Map();
    #pages = new Map();
    #dashboard;
    #order = 0;
    /** URL prefix dashkit routes are mounted under; set by router.dashkit() */
    prefix = '/admin';
    /** Panel title shown in the nav; set by router.dashkit() */
    brand = 'Admin';
    register(entries) {
        for (const entry of entries) {
            if (entry.kind === 'page')
                this.#addPage(entry);
            else
                this.#addResource(entry);
        }
    }
    #addResource(resource) {
        const name = resource.name;
        if (this.#resources.has(name)) {
            throw new Error(`Dashkit: cannot register resource "${name}" because ${taken('resource', name)}.`);
        }
        if (this.#pages.has(name)) {
            throw new Error(`Dashkit: cannot register resource "${name}" because ${taken('page', name)}.`);
        }
        resource.registrationIndex = this.#order++;
        this.#resources.set(name, resource);
    }
    #addPage(page) {
        const slug = page.slug;
        if (RESERVED_SLUGS.has(slug)) {
            throw new Error(`Dashkit: cannot register page "${slug}" because "${slug}" is reserved.`);
        }
        if (this.#pages.has(slug)) {
            throw new Error(`Dashkit: cannot register page "${slug}" because ${taken('page', slug)}.`);
        }
        if (this.#resources.has(slug)) {
            throw new Error(`Dashkit: cannot register page "${slug}" because ${taken('resource', slug)}.`);
        }
        page.registrationIndex = this.#order++;
        bindPage(page, this);
        this.#pages.set(slug, page);
    }
    get(name) {
        const resource = this.#resources.get(name);
        if (!resource) {
            throw new Error(`Dashkit: unknown resource "${name}". Did you register it in your start/dashkit.ts preload file?`);
        }
        return resource;
    }
    has(name) {
        return this.#resources.has(name);
    }
    all() {
        return [...this.#resources.values()];
    }
    /** `undefined` when no page uses this slug. */
    page(slug) {
        return this.#pages.get(slug);
    }
    pages() {
        return [...this.#pages.values()];
    }
    /**
     * The one panel dashboard. A second call throws. It does not take a
     * registration index: the nav item is pinned, not sorted.
     */
    dashboard(widgets) {
        if (this.#dashboard) {
            throw new Error('Dashkit: a dashboard is already registered.');
        }
        assertUniqueWidgetKeys(widgets);
        this.#dashboard = { widgets: [...widgets] };
    }
    /** `undefined` when `dashboard()` has not been called. */
    registeredDashboard() {
        return this.#dashboard;
    }
    /**
     * Drops the registered dashboard so a later `dashboard()` can replace it,
     * and so `GET :prefix` falls back to the first visible nav item.
     */
    clearDashboard() {
        this.#dashboard = undefined;
    }
}
