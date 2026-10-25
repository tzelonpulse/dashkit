import { AdminShell } from '../admin_shell'
import { ResourceTable } from '../resource_table'
import type { NavSchema, TableSchema } from '../types'

interface ResourceIndexPageProps {
  table: TableSchema
  nav?: NavSchema
}

/** One generic list page for every resource. */
export default function ResourceIndexPage({ table, nav }: ResourceIndexPageProps) {
  return (
    <AdminShell nav={nav}>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-6">
        <ResourceTable table={table} />
      </div>
    </AdminShell>
  )
}
