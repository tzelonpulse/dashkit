import { ensurePageAccess, inertiaOf, navProps } from "./handler_context.js";
const RESERVED_PROP_KEYS = ['page', 'nav'];
/**
 * GET :prefix/:slug when the slug is a page. Authorization runs before the
 * loader. `page` and `nav` are dashkit's props; a loader key with either
 * name throws instead of replacing them.
 */
export async function handlePage(ctx, registry, page) {
    if (!(await ensurePageAccess(ctx, page)))
        return;
    const loaderProps = page.props ? await page.props({ http: ctx }) : {};
    if (loaderProps === null || typeof loaderProps !== 'object' || Array.isArray(loaderProps)) {
        throw new Error(`definePage("${page.slug}"): props() must return an object.`);
    }
    for (const key of RESERVED_PROP_KEYS) {
        if (Object.prototype.hasOwnProperty.call(loaderProps, key)) {
            throw new Error(`definePage("${page.slug}"): props() returned "${key}", which dashkit sets on the page.`);
        }
    }
    const schema = {
        slug: page.slug,
        url: page.url(),
        title: page.title,
        heading: page.heading,
        ...(page.subheading !== undefined ? { subheading: page.subheading } : {}),
    };
    return inertiaOf(ctx).render(page.component, {
        page: schema,
        ...(await navProps(registry, ctx)),
        ...loaderProps,
    });
}
