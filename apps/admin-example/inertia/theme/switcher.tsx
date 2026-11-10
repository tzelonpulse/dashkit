import { useSyncExternalStore } from 'react'
import { SERVER_PREFS, applyPrefs, isThemeName, readPrefs, subscribePrefs } from './prefs'

/**
 * Theme and light/dark controls. The current values come from `<html>`
 * through useSyncExternalStore. Handlers write the DOM and localStorage.
 */
export function ThemeSwitcher() {
  const prefs = useSyncExternalStore(subscribePrefs, readPrefs, () => SERVER_PREFS)

  return (
    <div className="theme-switcher">
      <label>
        <span>Theme</span>
        <select
          aria-label="Theme"
          value={prefs.theme}
          onChange={(event) => {
            const next = event.target.value
            if (isThemeName(next)) applyPrefs(next, prefs.dark)
          }}
        >
          <option value="default">Default</option>
          <option value="warm">Warm</option>
          <option value="cool">Cool</option>
        </select>
      </label>
      <button
        type="button"
        aria-label={prefs.dark ? 'Switch to light mode' : 'Switch to dark mode'}
        onClick={() => applyPrefs(prefs.theme, !prefs.dark)}
      >
        {prefs.dark ? 'Light' : 'Dark'}
      </button>
    </div>
  )
}
