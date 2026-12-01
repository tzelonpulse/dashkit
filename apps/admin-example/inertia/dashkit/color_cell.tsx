import type { CustomCellProps } from '@tzelonpulse/dashkit/types'

export function ColorCell({ value }: CustomCellProps<'color'>) {
  const swatch = typeof value === 'string' ? value : ''
  if (!swatch) return <span className="text-muted-foreground">—</span>
  return (
    <span
      role="img"
      aria-label={swatch}
      className="inline-block size-5 rounded-full border"
      style={{ backgroundColor: swatch }}
    />
  )
}
