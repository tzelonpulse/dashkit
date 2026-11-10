import { Head } from '@inertiajs/react'
import type { ReactNode } from 'react'
import { AdminShell } from './admin_shell.js'
import { PageHeader } from './page_header.js'
import type { NavSchema, PageSchema } from './types.js'

interface PanelPageProps {
  page: PageSchema
  nav?: NavSchema
  children?: ReactNode
}

/**
 * Sidebar, document title, and heading for an app-owned page.
 * The app renders the body. Dashkit does not resolve page content.
 */
export function PanelPage({ page, nav, children }: PanelPageProps) {
  return (
    <AdminShell nav={nav}>
      <Head title={page.title} />
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6">
        <PageHeader title={page.heading} description={page.subheading} />
        {children}
      </div>
    </AdminShell>
  )
}
