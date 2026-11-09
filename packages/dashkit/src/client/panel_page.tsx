import { Head } from '@inertiajs/react'
import type { ReactNode } from 'react'
import { AdminShell } from './admin_shell.js'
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
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">{page.heading}</h1>
          {page.subheading ? (
            <p className="text-sm text-muted-foreground">{page.subheading}</p>
          ) : null}
        </header>
        {children}
      </div>
    </AdminShell>
  )
}
