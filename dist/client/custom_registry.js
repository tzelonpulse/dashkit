import { registerComponents, resolveComponent } from '#shared/component_registry';
/**
 * Call once in the app entry, before `createInertiaApp`. There is no React
 * context and no per-render merge. The same component again is a no-op.
 * A different component under the same name throws.
 */
export function registerDashkit(components) {
    registerComponents('field', components.fields);
    registerComponents('column', components.columns);
    registerComponents('entry', components.entries);
}
export function resolveField(component) {
    return resolveComponent('field', component);
}
export function resolveEntry(component) {
    return resolveComponent('entry', component);
}
export function resolveCell(component) {
    return resolveComponent('column', component);
}
