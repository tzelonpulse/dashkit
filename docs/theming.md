# Theme dashkit in 5 minutes

A theme is a CSS block that overrides tokens. There is no JS theme API and no new server config. With no `data-theme` set, the dashkit defaults apply.

```css
@import 'tailwindcss';
@import '@tzelonpulse/dashkit/theme.css';
@import './themes/ocean.css'; /* node ace make:dashkit:theme ocean */
@source '../../node_modules/@tzelonpulse/dashkit/dist/client';

:root {
  --primary: oklch(0.55 0.2 260);
  --radius: 0.75rem;
}
.dark {
  --primary: oklch(0.75 0.14 260);
  --radius: 0.75rem;
}
```

## Tokens

| Token | What it controls |
|---|---|
| `--background` | Page background. The shell root uses `bg-background`. |
| `--foreground` | Default text. The shell root uses `text-foreground`. |
| `--card` | Card surface. |
| `--card-foreground` | Text on cards. |
| `--popover` | Popover, menu, and select surface. |
| `--popover-foreground` | Text on those surfaces. |
| `--primary` | Primary buttons and links. |
| `--primary-foreground` | Text on primary. |
| `--secondary` | Secondary surfaces, including the gray badge. |
| `--secondary-foreground` | Text on secondary. |
| `--muted` | Muted surfaces. |
| `--muted-foreground` | Secondary text. Sidebar group labels use this. |
| `--accent` | Hover and accent surfaces outside the sidebar. |
| `--accent-foreground` | Text on accent. |
| `--destructive` | Destructive buttons and badges. |
| `--destructive-foreground` | Text on destructive. |
| `--success` | Success badges. |
| `--success-foreground` | Text on success. |
| `--warning` | Warning badges. |
| `--warning-foreground` | Text on warning. |
| `--info` | Info badges. |
| `--info-foreground` | Text on info. |
| `--border` | Borders inside `data-dashkit`. A bare `border` uses this, not `currentColor`. |
| `--input` | Input borders. |
| `--ring` | Focus rings. |
| `--overlay` | Modal and alert-dialog scrim (`bg-overlay`). Default `oklch(0 0 0 / 50%)` in both modes. |
| `--radius` | Corner radius. `@theme inline` maps it to `rounded-sm` through `rounded-xl` for the whole app. Dark mode keeps the light value unless a theme sets it again. |
| `--sidebar` | Sidebar background. Defaults to `var(--background)`. |
| `--sidebar-foreground` | Sidebar text. Defaults to `var(--foreground)`. |
| `--sidebar-primary` | Sidebar primary. Defaults to `var(--primary)`. |
| `--sidebar-primary-foreground` | Text on sidebar primary. Defaults to `var(--primary-foreground)`. |
| `--sidebar-accent` | Active nav item. Defaults to `var(--accent)`. |
| `--sidebar-accent-foreground` | Text on the active item. Defaults to `var(--accent-foreground)`. |
| `--sidebar-border` | Sidebar divider. Defaults to `var(--border)`. |
| `--sidebar-ring` | Sidebar focus ring. Defaults to `var(--ring)`. |
| `--font-sans` | Dashkit text (`font-sans` on the shell). Tailwind already defines this. Do not set it inside dashkit's `@theme`. Override it in your own `@theme` or on `:root`. |
| `--font-heading` | Page headings (`font-heading`). Unset by default, so it falls back to `--font-sans`. |

A `#rgb` / `#rrggbb` badge still picks its own text. `cells/colors.ts` chooses white or near-black by WCAG contrast against that hex. That is intentional and not a token. See [Tables](tables.md).

## Override tokens

Put the override after the dashkit import. Unlayered CSS wins over `@layer base`. A later `@layer base` block also wins, because it comes second in the same layer. Either of these works:

```css
:root { --primary: oklch(0.55 0.2 260); }
.dark { --primary: oklch(0.75 0.14 260); }
```

```css
@layer base {
  :root { --primary: oklch(0.55 0.2 260); }
  .dark { --primary: oklch(0.75 0.14 260); }
}
```

Overriding a token only in `:root` also overrides it in dark mode. The override is later than dashkit's `.dark`, or it sits outside the layer, so it wins for both modes. Always write `:root` and `.dark` as a pair.

`@theme inline` in `theme.css` replaces Tailwind's `rounded-sm`, `rounded-md`, `rounded-lg`, and `rounded-xl` with a scale based on `--radius`. A host that wants its own scale declares `@theme` after the dashkit import.

## Add a theme

A theme is a selector that overrides tokens, plus its dark variant. With both on `<html>`:

```css
@layer base {
  :root[data-theme='ocean'] { --primary: oklch(0.55 0.14 230); --radius: 0.75rem; }
  :root[data-theme='ocean'].dark { --primary: oklch(0.78 0.12 230); --radius: 0.75rem; }
}
```

The blocks stay in `@layer base`. The selectors are more specific than dashkit's `:root` and `.dark`, and an unlayered tweak after the import still wins over the theme.

```bash
node ace make:dashkit:theme ocean
node ace make:dashkit:theme ocean --force   # overwrite
```

The command writes `inertia/css/themes/ocean.css` with every token for light and dark, prefilled with dashkit's defaults, and prints the import line. The name must match `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`. `default` is rejected: Default means no `data-theme` attribute. An existing file is left in place unless you pass `--force`.

```css
@import '@tzelonpulse/dashkit/theme.css';
@import './themes/ocean.css';
```

```html
<html data-theme="ocean" class="dark">
```

Font lines in the generated file are comments. Uncomment them and set a real stack. `--font-heading` is not declared with `@theme inline { --font-heading: var(--font-heading, var(--font-sans)) }`, because that variable refers to itself and the fallback always wins.

Sidebar lines are `var(--background)` and the other surface tokens. Replace one with a literal to tint the sidebar.

## Dark mode

Put `class="dark"` on `<html>`. `theme.css` declares:

```css
@custom-variant dark (&:where(.dark, .dark *));
```

Every `dark:` utility follows that class, including portals, because `.dark` is on `<html>`. This is global: a host's own `dark:` utilities switch from `prefers-color-scheme` to the class once `theme.css` is imported. If you relied on `dark:` following the OS, add `.dark` from `matchMedia('(prefers-color-scheme: dark)')` before paint (see the example's `partials/theme_prefs.edge`). Dashkit does not ship a dark-mode toggle. The example app's header switcher is app code.

## Fonts and the sidebar

The shell uses `font-sans`. Page headings use `font-heading`, which is:

```css
@utility font-heading {
  font-family: var(--font-heading, var(--font-sans));
}
```

No web font is shipped. The default inherits the host stack.

The sidebar uses `bg-sidebar`, `text-sidebar-foreground`, `border-sidebar-border`, `bg-sidebar-accent`, `text-sidebar-accent-foreground`, `hover:bg-sidebar-accent/50`, and `focus-visible:ring-sidebar-ring`. Inactive links use `text-sidebar-foreground/70` and `hover:text-sidebar-foreground`, so a tinted sidebar does not pick up the page's muted text. The defaults point at the surface tokens, so the current look stays and an existing `--accent` override still themes the active item.

## Styling hooks

These names are public API. Renaming one is a breaking change. The same list is in [Architecture](architecture.md).

| Hook | Where |
|---|---|
| `data-dashkit` | Shell root, and the content root of dialog, alert-dialog, popover, select, dropdown-menu, and tooltip. Command palette content goes through the dialog. |
| `data-slot="shell"` | Shell root. It renders even when there is no nav. |
| `data-slot="sidebar"` | The aside. |
| `data-slot="brand"` | The brand line. |
| `data-slot="nav"` | The link list. |
| `data-slot="header"` | The page title region. A `div`, not a `<header>`. |
| `data-slot="content"` | The region beside the sidebar. |

```css
[data-slot='sidebar'] { border-right-width: 2px; }
```

Base rules are scoped. They do not restyle the host page:

```css
@layer base {
  :where([data-dashkit], [data-dashkit] *, [data-dashkit] ::before, [data-dashkit] ::after) {
    border-color: var(--color-border);
    outline-color: color-mix(in oklab, var(--color-ring) 50%, transparent);
  }
}
```

Background, text, and the sans font are classes on the shell root, not base rules.

## Shift-style tokens

shift-ui already uses dashkit's token names (`--background`, `--primary`, `--sidebar`, `--radius`, and the rest). Copy its `:root` and `.dark` blocks after the dashkit import. They apply as-is. Always keep the pair: a `:root`-only override also replaces the dark value.

```css
@import 'tailwindcss';
@import '@tzelonpulse/dashkit/theme.css';
@source '../../node_modules/@tzelonpulse/dashkit/dist/client';

/* Copied from shift-ui. Same names, so there is nothing to map. */
:root {
  --background: …;
  --foreground: …;
  --primary: …;
  --primary-foreground: …;
  --sidebar: …;
  --radius: …;
}
.dark {
  --background: …;
  --foreground: …;
  --primary: …;
  --primary-foreground: …;
  --sidebar: …;
}

/* shift-ui's radius scale sets every rounded-* step to var(--radius).
   Dashkit's @theme inline replaces rounded-sm through rounded-xl, so
   redeclare that scale after the dashkit import or the host scale is lost. */
@theme inline {
  --radius-sm: var(--radius);
  --radius-md: var(--radius);
  --radius-lg: var(--radius);
  --radius-xl: var(--radius);
}
```

Another design system that uses different names maps them onto dashkit's. Show both modes:

```css
:root {
  --background: var(--shift-bg);
  --foreground: var(--shift-fg);
  --primary: var(--shift-brand);
  --primary-foreground: var(--shift-on-brand);
  --radius: var(--shift-radius);
}
.dark {
  --background: var(--shift-bg-dark);
  --foreground: var(--shift-fg-dark);
  --primary: var(--shift-brand-dark);
  --primary-foreground: var(--shift-on-brand-dark);
  --radius: var(--shift-radius);
}
```

Either block can be unlayered or wrapped in `@layer base`. Both win, because they come after the dashkit import.

**Do not `@import` a design-system stylesheet that itself does `@import 'tailwindcss'`.** shift-ui's `styles.css` is one of those. Importing it loads Tailwind twice. Import or copy only its token blocks.

## Not in this slice

Branding config, a `colors()` helper that generates variables, a built-in dark-mode toggle in the core shell, and layout width or density variables are follow-ups. See the theming row in [Filament gap analysis](filament-gap-analysis.md).
