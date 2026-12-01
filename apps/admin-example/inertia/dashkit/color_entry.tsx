import type { CustomEntryProps } from '@tzelonpulse/dashkit/types'

export function ColorEntry({ label, value }: CustomEntryProps<'color'>) {
  const swatch = typeof value === 'string' ? value : ''

  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm text-muted-foreground">{label}</p>
      {swatch ? (
        <span className="inline-flex items-center gap-2 text-sm">
          <span
            role="img"
            aria-label={swatch}
            className="size-5 rounded-full border"
            style={{ backgroundColor: swatch }}
          />
          {swatch}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      )}
    </div>
  )
}
