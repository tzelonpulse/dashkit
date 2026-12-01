import { jsx as _jsx } from "react/jsx-runtime";
import { ActionButton } from './action_button.js';
/**
 * A denied button only needs the chrome. Confirm, form nodes, and `formUrl`
 * stay off the spec, so a disabled row never fetches a modal.
 */
function bareSpec(action) {
    return { name: action.name, label: action.label, color: action.color, url: action.url };
}
export function ActionBar({ actions, recordId, context, onForbidden, onRefresh, disabledActions, }) {
    if (actions.length === 0)
        return null;
    return (_jsx("div", { className: "flex items-center gap-2", children: actions.map((action) => {
            const disabledReason = disabledActions?.[action.name];
            return (_jsx(ActionButton, { action: disabledReason ? bareSpec(action) : action, recordId: recordId, context: context, onForbidden: onForbidden, onRefresh: onRefresh, disabledReason: disabledReason }, action.name));
        }) }));
}
