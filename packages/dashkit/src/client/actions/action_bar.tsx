import type { ActionSpec } from '../types'
import { ActionButton } from './action_button'

interface ActionBarProps {
  actions: ActionSpec[]
  recordId: string | number | null
  /** Row actions: a 403 means the table is stale and should reload. */
  onForbidden?: () => void | Promise<void>
}

export function ActionBar({ actions, recordId, onForbidden }: ActionBarProps) {
  if (actions.length === 0) return null

  return (
    <div className="flex items-center gap-2">
      {actions.map((action) => (
        <ActionButton
          key={action.name}
          action={action}
          recordId={recordId}
          onForbidden={onForbidden}
        />
      ))}
    </div>
  )
}
