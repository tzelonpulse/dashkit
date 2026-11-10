import type { ReactNode } from 'react'
import { cn } from './lib/utils.js'

/**
 * The page title region. One component owns `data-slot="header"`.
 * It is a div: a host `header` element rule must not reach it.
 */
export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string
  description?: string | null
  actions?: ReactNode
  className?: string
}) {
  return (
    <div
      data-slot="header"
      className={cn('flex items-center justify-between gap-4', className)}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold">{title}</h1>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  )
}
