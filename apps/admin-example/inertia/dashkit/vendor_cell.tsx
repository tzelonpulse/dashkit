import type { CustomCellProps } from '@tzelonpulse/dashkit/types'

export function VendorCell({ value }: CustomCellProps<'vendor'>) {
  const record =
    value && typeof value === 'object' ? (value as { name?: string | null; domain?: string | null }) : {}
  const name = record.name ?? '—'
  const domain = record.domain ?? ''

  return (
    <span className="inline-flex items-center gap-2">
      <span
        aria-hidden="true"
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium"
      >
        {(typeof record.name === 'string' ? record.name : '?').slice(0, 1)}
      </span>
      <span>
        <span className="block font-medium">{name}</span>
        {domain ? <span className="block text-xs text-muted-foreground">{domain}</span> : null}
      </span>
    </span>
  )
}
