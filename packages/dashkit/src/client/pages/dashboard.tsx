import { Head } from '@inertiajs/react'
import { AdminShell } from '../admin_shell.js'
import { PageHeader } from '../page_header.js'
import type { DashboardSchema, NavSchema } from '../types.js'
import { renderWidget } from '../widgets/renderers.js'

interface DashboardPageProps {
  dashboard: DashboardSchema
  nav?: NavSchema
}

/** One generic dashboard for every registered stat. There is no per-app React. */
export default function DashboardPage({ dashboard, nav }: DashboardPageProps) {
  return (
    <AdminShell nav={nav}>
      <Head title="Dashboard" />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6">
        <PageHeader title="Dashboard" />
        {dashboard.empty ? (
          <p className="text-sm text-muted-foreground">{dashboard.empty}</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {dashboard.widgets.map((widget) => (
              <div key={widget.key}>{renderWidget(widget)}</div>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  )
}
