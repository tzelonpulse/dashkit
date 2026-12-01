import type { CustomEntryProps } from '@tzelonpulse/dashkit/types'

interface Pillar {
  name: string
  score: number
}

export function PillarSummaryEntry({ label, value }: CustomEntryProps<'pillar-summary'>) {
  const pillars = Array.isArray(value) ? (value as Pillar[]) : []

  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm text-muted-foreground">{label}</p>
      {pillars.length === 0 ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <ul className="flex flex-col gap-1 text-sm">
          {pillars.map((pillar) => (
            <li key={pillar.name}>
              {pillar.name}: {pillar.score}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
