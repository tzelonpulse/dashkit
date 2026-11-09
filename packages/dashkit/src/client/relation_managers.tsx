import { router } from '@inertiajs/react'
import { Badge } from './ui/badge.js'
import { ResourceTable } from './resource_table.js'
import { cn } from './lib/utils.js'
import type { RelationSchema } from './types.js'

/**
 * Tabs plus the active child table. Switching tabs reloads the relations
 * prop only, so the owner form schema and unsaved values stay put.
 */
export function RelationManagers({ relations }: { relations: RelationSchema }) {
  function open(name: string) {
    if (name === relations.active) return
    router.reload({
      only: ['relations'],
      data: { relation: name },
    })
  }

  return (
    <section className="flex flex-col gap-4">
      <div role="tablist" className="flex gap-1 border-b">
        {relations.tabs.map((tab) => {
          const selected = tab.name === relations.active
          return (
            <button
              key={tab.name}
              type="button"
              role="tab"
              aria-selected={selected}
              className={cn(
                '-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm',
                selected
                  ? 'border-foreground font-medium text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
              onClick={() => open(tab.name)}
            >
              {tab.label}
              {tab.badge !== null && <Badge variant="secondary">{tab.badge}</Badge>}
            </button>
          )
        })}
      </div>
      <ResourceTable key={relations.active} table={relations.table} embedded />
    </section>
  )
}
