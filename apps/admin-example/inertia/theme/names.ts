/** Allowlist and storage keys. The Edge pre-paint script repeats these strings. */
export const THEMES = ['default', 'warm', 'cool'] as const

export type ThemeName = (typeof THEMES)[number]

export const THEME_STORAGE_KEY = 'dashkit-theme'
export const MODE_STORAGE_KEY = 'dashkit-mode'
