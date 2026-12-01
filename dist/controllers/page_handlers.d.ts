import type { HttpContext } from '@adonisjs/core/http';
import type { PageDefinition } from '../define_page.ts';
import type { DashkitRegistry } from '../registry.ts';
/**
 * GET :prefix/:slug when the slug is a page. Authorization runs before the
 * loader. `page` and `nav` are dashkit's props; a loader key with either
 * name throws instead of replacing them.
 */
export declare function handlePage(ctx: HttpContext, registry: DashkitRegistry, page: PageDefinition): Promise<unknown>;
