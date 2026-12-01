const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const mounts = new WeakMap();
export function bindPage(page, mount) {
    mounts.set(page, mount);
}
export function panelRoot(prefix) {
    if (prefix === '' || prefix === '/')
        return '/';
    return prefix.endsWith('/') ? prefix.slice(0, -1) : prefix;
}
export function panelPath(prefix, slug) {
    const base = panelRoot(prefix);
    return base === '/' ? `/${slug}` : `${base}/${slug}`;
}
function kebabFromTitle(title) {
    return title
        .trim()
        .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}
function pageUrl(page, query) {
    const mount = mounts.get(page);
    if (!mount) {
        throw new Error(`Dashkit: page "${page.slug}" is not registered. Register it before calling url().`);
    }
    const path = panelPath(mount.prefix, page.slug);
    if (!query)
        return path;
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
        if (value === undefined || value === null)
            continue;
        params.append(key, String(value));
    }
    const qs = params.toString();
    return qs === '' ? path : `${path}?${qs}`;
}
export function definePage(config) {
    if (config.title.trim() === '') {
        throw new Error('definePage: title is required.');
    }
    const slug = config.slug === undefined ? kebabFromTitle(config.title) : config.slug;
    if (!SLUG.test(slug)) {
        throw new Error(config.slug === undefined
            ? `definePage: title "${config.title}" does not produce a kebab-case slug.`
            : `definePage: slug "${config.slug}" must be kebab-case.`);
    }
    if (config.component.trim() === '') {
        throw new Error(`definePage("${slug}"): component is required.`);
    }
    const page = {
        kind: 'page',
        slug,
        title: config.title,
        heading: config.heading ?? config.title,
        ...(config.subheading !== undefined ? { subheading: config.subheading } : {}),
        component: config.component,
        props: config.props,
        nav: config.nav,
        authorize: config.authorize,
        ...(config.headerActions !== undefined ? { headerActions: config.headerActions } : {}),
        ...(config.headerWidgets !== undefined ? { headerWidgets: config.headerWidgets } : {}),
        ...(config.footerWidgets !== undefined ? { footerWidgets: config.footerWidgets } : {}),
        registrationIndex: 0,
        url(query) {
            return pageUrl(page, query);
        },
    };
    return page;
}
