export interface NavActiveItem {
  url: string
  /** Match only this path. Set on the dashboard so `/admin` is not active on `/admin/posts`. */
  exact?: boolean
}

function pathOf(url: string): string {
  const path = url.split(/[?#]/)[0] || '/'
  if (path.length > 1 && path.endsWith('/')) return path.slice(0, -1)
  return path
}

/** Client active state. Query strings are ignored. `exact` skips the prefix match. */
export function isNavItemActive(currentUrl: string, item: NavActiveItem): boolean {
  const path = pathOf(currentUrl)
  const itemPath = pathOf(item.url)
  if (item.exact) return path === itemPath
  if (path === itemPath) return true
  const prefix = itemPath.endsWith('/') ? itemPath : `${itemPath}/`
  return path.startsWith(prefix)
}
