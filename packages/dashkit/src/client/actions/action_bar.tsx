import type { ActionSpec } from '../types'
import { ActionButton } from './action_button'

interface ActionBarProps {
  actions: ActionSpec[]
  recordId: string | number | null
  /** Row actions: a 403 means the table is stale and should reload. */
  onForbidden?: () => void | Promise<void>
  /** Action name → policy message. Those buttons render disabled. */
  disabledActions?: Record<string, string>
}

/** A denied button only needs the chrome. Confirm and form stay off the spec. */
function bareSpec(action: ActionSpec): ActionSpec {
  return { name: action.name, label: action.label, color: action.color, url: action.url }
}

export function ActionBar({ actions, recordId, onForbidden, disabledActions }: ActionBarProps) {
  if (actions.length === 0) return null

  return (
    <div className="flex items-center gap-2">
      {actions.map((action) => {
        const disabledReason = disabledActions?.[action.name]
        return (
          <ActionButton
            key={action.name}
            action={disabledReason ? bareSpec(action) : action}
            recordId={recordId}
            onForbidden={onForbidden}
            disabledReason={disabledReason}
          />
        )
      })}
    </div>
  )
}
