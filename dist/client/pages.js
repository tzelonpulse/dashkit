/**
 * Dashkit's page map, keyed by the component names its controllers render.
 * Spread into the app's resolver with local pages taking precedence:
 *
 *   resolve: (name) =>
 *     resolvePageComponent([`./pages/${name}.tsx`, name], {
 *       ...dashkitPages,
 *       ...import.meta.glob<ResolvedComponent>('./pages/**\/*.tsx'),
 *     }, layout)
 *
 * A local `./pages/dashkit/form.tsx` file resolves first — that's the
 * override mechanism.
 */
export const dashkitPages = {
    'dashkit/form': () => import('./pages/form.js'),
    'dashkit/index': () => import('./pages/index.js'),
    'dashkit/dashboard': () => import('./pages/dashboard.js'),
};
