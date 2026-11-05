import type { HttpContext } from '@adonisjs/core/http'
import type { AccessResult, ResourceAbility } from '../authorization.ts'
import { ScopedSource } from '../data_source/scoped_source.ts'
import type { ResourceDefinition } from '../define_resource.ts'
import { humanize } from '../fields.ts'
import type { RelationDef } from '../relations.ts'
import type { RelationQuery, RelationSchema, RelationTab } from './relation_types.ts'
import { buildTable } from './table_builder.ts'

export interface BuildRelationsOptions {
  definitions: RelationDef[]
  /** Null when the named resource is not registered */
  resolve: (name: string) => ResourceDefinition<any> | null
  ownerId: string | number
  /** Owner record URL without a page, e.g. "/admin/posts/7" */
  ownerBase: string
  /** Page the embedded table visits, e.g. "/admin/posts/7/edit" */
  pageUrl: string
  prefix: string
  /** ?relation= — falls back to the first visible manager */
  active: string | null
  query: RelationQuery
  /** View pages hide create, edit, and row actions */
  readOnly: boolean
  can: (
    resource: ResourceDefinition<any>,
    ability: ResourceAbility,
    record?: unknown
  ) => Promise<boolean> | boolean
  /** Same check as `can`, with the denial message. Handlers pass `accessFor`. */
  access?: (
    resource: ResourceDefinition<any>,
    ability: ResourceAbility,
    record?: unknown
  ) => Promise<AccessResult> | AccessResult
  /** Passed through to the child table so `.visible()` / `.hidden()` see the request. */
  http?: HttpContext
}

/**
 * Compile an owner's relation managers. The active one becomes a TableSchema
 * scoped to the owner; the rest are tabs with a count badge. A child the
 * current user cannot viewAny is left out entirely.
 */
export async function buildRelations(
  options: BuildRelationsOptions
): Promise<RelationSchema | undefined> {
  const visible: Array<{ def: RelationDef; child: ResourceDefinition<any> }> = []

  for (const def of options.definitions) {
    const child = options.resolve(def.resource)
    if (!child) {
      throw new Error(`Dashkit: relation "${def.resource}" is not a registered resource.`)
    }
    if (!(await options.can(child, 'viewAny'))) continue
    visible.push({ def, child })
  }

  if (visible.length === 0) return undefined

  const active = visible.find((entry) => entry.def.resource === options.active) ?? visible[0]

  const tabs: RelationTab[] = []
  for (const entry of visible) {
    const scoped = new ScopedSource(entry.child.source, entry.def.foreignKey, options.ownerId)
    const count = await scoped.list({ page: 1, perPage: 1 })
    tabs.push({
      name: entry.def.resource,
      label: entry.def.labelText ?? humanize(entry.def.resource),
      badge: count.total > 0 ? count.total : null,
    })
  }

  const scoped = new ScopedSource(active.child.source, active.def.foreignKey, options.ownerId)
  const collection = `${options.ownerBase}/relations/${active.def.resource}`
  const childAccess = options.access
  const table = await buildTable(active.child, {
    page: options.query.page,
    perPage: options.query.perPage,
    sort: options.query.sort,
    search: options.query.search,
    filters: options.query.filters,
    prefix: options.prefix,
    can: (ability, record) => options.can(active.child, ability, record),
    ...(childAccess
      ? {
          access: async (ability: ResourceAbility, record?: unknown) =>
            childAccess(active.child, ability, record),
        }
      : {}),
    http: options.http,
    source: scoped,
    urls: { index: collection, create: `${collection}/create` },
    omitKeys: [active.def.foreignKey],
    readOnly: options.readOnly,
    embed: {
      url: options.pageUrl,
      query: 'rel',
      relation: active.def.resource,
    },
  })

  return { active: active.def.resource, tabs, table }
}
