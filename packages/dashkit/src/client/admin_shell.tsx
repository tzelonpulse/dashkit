import { Link, usePage } from '@inertiajs/react'
import type { ReactNode } from 'react'
import { Badge } from './ui/badge.js'
import { TooltipProvider } from './ui/tooltip.js'
import { cn } from './lib/utils.js'
import type { NavItem, NavSchema } from './types.js'

interface AdminShellProps {
  nav?: NavSchema
  children: ReactNode
}

function isActive(currentUrl: string, item: NavItem): boolean {
  return (
    currentUrl === item.url ||
    currentUrl.startsWith(`${item.url}/`) ||
    currentUrl.startsWith(`${item.url}?`)
  )
}

function NavLink({ item }: { item: NavItem }) {
  const { url } = usePage()

  return (
    <Link
      href={item.url}
      className={cn(
        'flex items-center justify-between rounded-md px-3 py-2 text-sm transition-colors',
        isActive(url, item)
          ? 'bg-accent font-medium text-accent-foreground'
          : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
      )}
    >
      <span>{item.label}</span>
      {item.badge !== undefined && <Badge variant="secondary">{item.badge}</Badge>}
    </Link>
  )
}

function NavGroup({ label, items }: { label: string | null; items: NavItem[] }) {
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <p className="px-3 pt-4 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {label}
        </p>
      )}
      {items.map((item) => (
        <NavLink key={item.url} item={item} />
      ))}
    </div>
  )
}

/** Groups in first-appearance order; ungrouped items lead. */
function groupItems(items: NavItem[]): Array<{ label: string | null; items: NavItem[] }> {
  const groups: Array<{ label: string | null; items: NavItem[] }> = []
  for (const item of items) {
    const label = item.group ?? null
    const existing = groups.find((group) => group.label === label)
    if (existing) existing.items.push(item)
    else groups.push({ label, items: [item] })
  }
  return groups
}

/**
 * The panel chrome: sidebar built from the server-computed NavSchema.
 * Pages render inside it; when no nav is present (partial reloads never
 * refetch it, standalone usage) the shell degrades to a plain container.
 */
export function AdminShell({ nav, children }: AdminShellProps) {
  return (
    <TooltipProvider>
      {nav ? (
        <div className="flex min-h-full">
          <aside className="w-56 shrink-0 border-r bg-background px-3 py-4">
            <p className="px-3 pb-3 text-base font-semibold">{nav.brand}</p>
            <nav className="flex flex-col gap-1">
              {groupItems(nav.items).map((group) => (
                <NavGroup
                  key={group.label ?? '__ungrouped'}
                  label={group.label}
                  items={group.items}
                />
              ))}
            </nav>
          </aside>
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      ) : (
        children
      )}
    </TooltipProvider>
  )
}
