import type { ActionSpec } from '../types.js'
import { ActionButton } from './action_button.js'

interface ActionBarProps {
  actions: ActionSpec[]
  recordId: string | number | null
  /** Record page redirects; a table refreshes in place. */
  context: 'record' | 'table'
  /** Row actions: a 403 means the table is stale and should reload. */
  onForbidden?: () => void | Promise<void>
  /** Successful table refresh. Embedded tables reload only themselves. */
  onRefresh?: () => void | Promise<void>
  /** Action name → policy message. Those buttons render disabled. */
  disabledActions?: Record<string, string>
}

/**
 * A denied button only needs the chrome. Confirm, form nodes, and `formUrl`
 * stay off the spec, so a disabled row never fetches a modal.
 */
function bareSpec(action: ActionSpec): ActionSpec {
  return { name: action.name, label: action.label, color: action.color, url: action.url }
}

export function ActionBar({
  actions,
  recordId,
  context,
  onForbidden,
  onRefresh,
  disabledActions,
}: ActionBarProps) {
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
            context={context}
            onForbidden={onForbidden}
            onRefresh={onRefresh}
            disabledReason={disabledReason}
          />
        )
      })}
    </div>
  )
}
