import type { CustomCellProps } from '@tzelonpulse/dashkit/types'

interface ScoreValue {
  score: number | null
  tenants: Array<{ name: string; score: number }>
}

function readScore(value: unknown): ScoreValue {
  if (!value || typeof value !== 'object') return { score: null, tenants: [] }
  const record = value as Partial<ScoreValue>
  return {
    score: typeof record.score === 'number' ? record.score : null,
    tenants: Array.isArray(record.tenants) ? record.tenants : [],
  }
}

export function ScoreIconCell({ value }: CustomCellProps<'score-icon'>) {
  const score = readScore(value)
  const label = score.score === null ? 'No score' : `Score ${score.score}`

  return (
    <span className="group relative inline-flex">
      <span role="img" aria-label={label} className="inline-flex items-center gap-1">
          <span aria-hidden="true" className="inline-block size-4 rounded-full bg-foreground/80" />
        <span>{score.score ?? '—'}</span>
      </span>
      <span
        role="tooltip"
        className="pointer-events-none absolute top-full left-0 z-10 mt-1 hidden w-max rounded-md bg-foreground px-2 py-1 text-xs text-background group-hover:block"
      >
        {score.tenants.length === 0 ? (
          'No tenant scores'
        ) : (
          <ul>
            {score.tenants.map((tenant) => (
              <li key={tenant.name}>
                {tenant.name}: {tenant.score}
              </li>
            ))}
          </ul>
        )}
      </span>
    </span>
  )
}
