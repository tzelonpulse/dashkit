---
"@tzelonpulse/dashkit": minor
---

Theme dashkit with CSS variables. Defaults now live in `@layer base`, so a later override wins. Importing `theme.css` switches `dark:` utilities from `prefers-color-scheme` to the `.dark` class for the whole app. If you relied on `dark:` following the OS, add `.dark` from `matchMedia('(prefers-color-scheme: dark)')` before paint (see the example's `partials/theme_prefs.edge`). Borders inside dashkit follow `--border`. Add a theme with `node ace make:dashkit:theme <name>`.
