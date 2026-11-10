import { Link, usePage } from '@inertiajs/react'
import type { ReactNode } from 'react'
import { Badge } from './ui/badge.js'
import { TooltipProvider } from './ui/tooltip.js'
import { cn } from './lib/utils.js'
import { isNavItemActive } from './nav_active.js'
import type { NavItem, NavSchema } from './types.js'

interface AdminShellProps {
  nav?: NavSchema
  children: ReactNode
}

function isActive(currentUrl: string, item: NavItem): boolean {
  return isNavItemActive(currentUrl, item)
}

function NavLink({ item }: { item: NavItem }) {
  const { url } = usePage()

  return (
    <Link
      href={item.url}
      className={cn(
        'flex items-center justify-between rounded-md px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
        isActive(url, item)
          ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
          : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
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
 * The shell root renders with or without nav, so portaled content and
 * bare borders stay inside `data-dashkit` either way. Page titles use
 * `PageHeader` (`data-slot="header"`) inside the content slot.
 */
export function AdminShell({ nav, children }: AdminShellProps) {
  return (
    <TooltipProvider>
      <div
        data-dashkit=""
        data-slot="shell"
        className={cn('min-h-full bg-background font-sans text-foreground', nav && 'flex')}
      >
        {nav ? (
          <aside
            data-slot="sidebar"
            className="w-56 shrink-0 border-r border-sidebar-border bg-sidebar px-3 py-4 text-sidebar-foreground"
          >
            <p data-slot="brand" className="px-3 pb-3 text-base font-semibold">
              {nav.brand}
            </p>
            <nav data-slot="nav" className="flex flex-col gap-1">
              {groupItems(nav.items).map((group) => (
                <NavGroup
                  key={group.label ?? '__ungrouped'}
                  label={group.label}
                  items={group.items}
                />
              ))}
            </nav>
          </aside>
        ) : null}
        <div data-slot="content" className="min-w-0 flex-1">
          {children}
        </div>
      </div>
    </TooltipProvider>
  )
}
