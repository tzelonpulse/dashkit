import type { ActionSpec } from '../types'
import { ActionButton } from './action_button'

interface ActionBarProps {
  actions: ActionSpec[]
  recordId: string | number | null
}

export function ActionBar({ actions, recordId }: ActionBarProps) {
  if (actions.length === 0) return null

  return (
    <div className="flex items-center gap-2">
      {actions.map((action) => (
        <ActionButton key={action.name} action={action} recordId={recordId} />
      ))}
    </div>
  )
}
