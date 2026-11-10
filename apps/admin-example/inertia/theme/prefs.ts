import { MODE_STORAGE_KEY, THEME_STORAGE_KEY, THEMES, type ThemeName } from './names'

export type ThemePrefs = {
  theme: ThemeName
  dark: boolean
}

export function isThemeName(value: string | null | undefined): value is ThemeName {
  return THEMES.includes(value as ThemeName)
}

export const SERVER_PREFS: ThemePrefs = { theme: 'default', dark: false }
let current: ThemePrefs = SERVER_PREFS

/** Reads `<html>`. The server snapshot is default / light. */
export function readPrefs(): ThemePrefs {
  if (typeof document === 'undefined') return SERVER_PREFS
  const raw = document.documentElement.dataset.theme
  const theme = isThemeName(raw) ? raw : 'default'
  const dark = document.documentElement.classList.contains('dark')
  if (current.theme === theme && current.dark === dark) return current
  current = { theme, dark }
  return current
}

export function subscribePrefs(onChange: () => void): () => void {
  if (typeof document === 'undefined') return () => {}
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme'],
  })
  return () => observer.disconnect()
}

/** Writes the DOM and localStorage. Called from the switcher's handlers. */
export function applyPrefs(theme: ThemeName, dark: boolean): void {
  const root = document.documentElement
  if (theme === 'default') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', theme)
  root.classList.toggle('dark', dark)
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
    localStorage.setItem(MODE_STORAGE_KEY, dark ? 'dark' : 'light')
  } catch {
    // Private mode can reject storage. The DOM change still applies.
  }
}
