import type { HttpContext } from '@adonisjs/core/http'
import type { AuthorizeHook } from './authorization.ts'
import type { NavConfig } from './define_resource.ts'

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** The mount `router.dashkit()` writes. `url()` reads `prefix` when it is called. */
interface PanelMount {
  prefix: string
}

export interface PageContext {
  http: HttpContext
}

export type PageQuery = Record<string, string | number | boolean | null | undefined>

type PagePropsLoader = (
  ctx: PageContext
) => Record<string, unknown> | Promise<Record<string, unknown>>

export interface PageConfig {
  /** URL slug. Defaults to the kebab-case of `title`. */
  slug?: string
  /** Nav label and heading default. Also the document title. */
  title: string
  /** Page heading. Defaults to `title`. */
  heading?: string
  subheading?: string
  /** Inertia page name, resolved by the app. */
  component: string
  /** JSON-safe props. Runs only after `access` is allowed. */
  props?: PagePropsLoader
  nav?: NavConfig
  /** Ability `access`, no record. Absent means allowed. */
  authorize?: AuthorizeHook
  /**
   * Stored for a follow-up page-action endpoint. This slice does not render
   * or route them.
   */
  headerActions?: readonly unknown[]
  /** Stored for dashboard widgets (#19). Not rendered in this slice. */
  headerWidgets?: readonly unknown[]
  /** Stored for dashboard widgets (#19). Not rendered in this slice. */
  footerWidgets?: readonly unknown[]
}

export interface PageDefinition {
  kind: 'page'
  slug: string
  title: string
  heading: string
  subheading?: string
  component: string
  props?: PagePropsLoader
  nav?: NavConfig
  authorize?: AuthorizeHook
  headerActions?: readonly unknown[]
  headerWidgets?: readonly unknown[]
  footerWidgets?: readonly unknown[]
  /** Set by `DashkitRegistry.register`. Sort fallback for the merged nav. */
  registrationIndex: number
  url(query?: PageQuery): string
}

const mounts = new WeakMap<PageDefinition, PanelMount>()

export function bindPage(page: PageDefinition, mount: PanelMount): void {
  mounts.set(page, mount)
}

export function panelRoot(prefix: string): string {
  if (prefix === '' || prefix === '/') return '/'
  return prefix.endsWith('/') ? prefix.slice(0, -1) : prefix
}

export function panelPath(prefix: string, slug: string): string {
  const base = panelRoot(prefix)
  return base === '/' ? `/${slug}` : `${base}/${slug}`
}

function kebabFromTitle(title: string): string {
  return title
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function pageUrl(page: PageDefinition, query?: PageQuery): string {
  const mount = mounts.get(page)
  if (!mount) {
    throw new Error(
      `Dashkit: page "${page.slug}" is not registered. Register it before calling url().`
    )
  }
  const path = panelPath(mount.prefix, page.slug)
  if (!query) return path
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue
    params.append(key, String(value))
  }
  const qs = params.toString()
  return qs === '' ? path : `${path}?${qs}`
}

export function definePage(config: PageConfig): PageDefinition {
  if (config.title.trim() === '') {
    throw new Error('definePage: title is required.')
  }
  const slug = config.slug === undefined ? kebabFromTitle(config.title) : config.slug
  if (!SLUG.test(slug)) {
    throw new Error(
      config.slug === undefined
        ? `definePage: title "${config.title}" does not produce a kebab-case slug.`
        : `definePage: slug "${config.slug}" must be kebab-case.`
    )
  }
  if (config.component.trim() === '') {
    throw new Error(`definePage("${slug}"): component is required.`)
  }

  const page: PageDefinition = {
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
      return pageUrl(page, query)
    },
  }
  return page
}
