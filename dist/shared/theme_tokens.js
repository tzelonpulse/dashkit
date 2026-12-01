/**
 * The token list theme.css and `make:dashkit:theme` both follow.
 * theme.css is hand-written. A unit test fails when the two drift.
 * `--radius` is light-only. Sidebar tokens reference the surface tokens
 * so today's look stays, and a literal value tints the sidebar.
 */
export const THEME_TOKENS = [
    {
        name: '--background',
        group: 'surfaces',
        comment: 'Surfaces and text',
        light: 'oklch(1 0 0)',
        dark: 'oklch(0.145 0 0)',
    },
    {
        name: '--foreground',
        group: 'surfaces',
        light: 'oklch(0.145 0 0)',
        dark: 'oklch(0.985 0 0)',
    },
    {
        name: '--card',
        group: 'surfaces',
        light: 'oklch(1 0 0)',
        dark: 'oklch(0.205 0 0)',
    },
    {
        name: '--card-foreground',
        group: 'surfaces',
        light: 'oklch(0.145 0 0)',
        dark: 'oklch(0.985 0 0)',
    },
    {
        name: '--popover',
        group: 'surfaces',
        light: 'oklch(1 0 0)',
        dark: 'oklch(0.205 0 0)',
    },
    {
        name: '--popover-foreground',
        group: 'surfaces',
        light: 'oklch(0.145 0 0)',
        dark: 'oklch(0.985 0 0)',
    },
    {
        name: '--primary',
        group: 'primary',
        comment: 'Primary',
        light: 'oklch(0.205 0 0)',
        dark: 'oklch(0.922 0 0)',
    },
    {
        name: '--primary-foreground',
        group: 'primary',
        light: 'oklch(0.985 0 0)',
        dark: 'oklch(0.205 0 0)',
    },
    {
        name: '--secondary',
        group: 'secondary',
        comment: 'Secondary',
        light: 'oklch(0.97 0 0)',
        dark: 'oklch(0.269 0 0)',
    },
    {
        name: '--secondary-foreground',
        group: 'secondary',
        light: 'oklch(0.205 0 0)',
        dark: 'oklch(0.985 0 0)',
    },
    {
        name: '--muted',
        group: 'muted',
        comment: 'Muted',
        light: 'oklch(0.97 0 0)',
        dark: 'oklch(0.269 0 0)',
    },
    {
        name: '--muted-foreground',
        group: 'muted',
        light: 'oklch(0.556 0 0)',
        dark: 'oklch(0.708 0 0)',
    },
    {
        name: '--accent',
        group: 'accent',
        comment: 'Accent',
        light: 'oklch(0.97 0 0)',
        dark: 'oklch(0.269 0 0)',
    },
    {
        name: '--accent-foreground',
        group: 'accent',
        light: 'oklch(0.205 0 0)',
        dark: 'oklch(0.985 0 0)',
    },
    {
        name: '--destructive',
        group: 'destructive',
        comment: 'Destructive',
        light: 'oklch(0.577 0.245 27.325)',
        dark: 'oklch(0.704 0.191 22.216)',
    },
    {
        name: '--destructive-foreground',
        group: 'destructive',
        light: 'oklch(0.985 0 0)',
        dark: 'oklch(0.985 0 0)',
    },
    {
        name: '--success',
        group: 'success',
        comment: 'Success',
        light: 'oklch(0.627 0.194 149.214)',
        dark: 'oklch(0.723 0.191 149.5)',
    },
    {
        name: '--success-foreground',
        group: 'success',
        light: 'oklch(0.985 0 0)',
        dark: 'oklch(0.145 0.03 150)',
    },
    {
        name: '--warning',
        group: 'warning',
        comment: 'Warning',
        light: 'oklch(0.769 0.188 70.08)',
        dark: 'oklch(0.828 0.189 84.429)',
    },
    {
        name: '--warning-foreground',
        group: 'warning',
        light: 'oklch(0.28 0.07 46)',
        dark: 'oklch(0.28 0.07 46)',
    },
    {
        name: '--info',
        group: 'info',
        comment: 'Info',
        light: 'oklch(0.546 0.215 262.881)',
        dark: 'oklch(0.715 0.143 254.624)',
    },
    {
        name: '--info-foreground',
        group: 'info',
        light: 'oklch(0.985 0 0)',
        dark: 'oklch(0.145 0.03 255)',
    },
    {
        name: '--border',
        group: 'chrome',
        comment: 'Border, input, focus ring, and the modal scrim',
        light: 'oklch(0.922 0 0)',
        dark: 'oklch(1 0 0 / 10%)',
    },
    {
        name: '--input',
        group: 'chrome',
        light: 'oklch(0.922 0 0)',
        dark: 'oklch(1 0 0 / 15%)',
    },
    {
        name: '--ring',
        group: 'chrome',
        light: 'oklch(0.708 0 0)',
        dark: 'oklch(0.556 0 0)',
    },
    {
        name: '--overlay',
        group: 'chrome',
        light: 'oklch(0 0 0 / 50%)',
        dark: 'oklch(0 0 0 / 50%)',
    },
    {
        name: '--radius',
        group: 'radius',
        comment: 'Corner radius. Dark mode keeps this value',
        light: '0.625rem',
    },
    {
        name: '--sidebar',
        group: 'sidebar',
        comment: 'Sidebar. These reference the surface tokens. Set a literal to tint the sidebar',
        light: 'var(--background)',
        dark: 'var(--background)',
    },
    {
        name: '--sidebar-foreground',
        group: 'sidebar',
        light: 'var(--foreground)',
        dark: 'var(--foreground)',
    },
    {
        name: '--sidebar-primary',
        group: 'sidebar',
        light: 'var(--primary)',
        dark: 'var(--primary)',
    },
    {
        name: '--sidebar-primary-foreground',
        group: 'sidebar',
        light: 'var(--primary-foreground)',
        dark: 'var(--primary-foreground)',
    },
    {
        name: '--sidebar-accent',
        group: 'sidebar',
        light: 'var(--accent)',
        dark: 'var(--accent)',
    },
    {
        name: '--sidebar-accent-foreground',
        group: 'sidebar',
        light: 'var(--accent-foreground)',
        dark: 'var(--accent-foreground)',
    },
    {
        name: '--sidebar-border',
        group: 'sidebar',
        light: 'var(--border)',
        dark: 'var(--border)',
    },
    {
        name: '--sidebar-ring',
        group: 'sidebar',
        light: 'var(--ring)',
        dark: 'var(--ring)',
    },
];
/** `default` means no data-theme attribute. */
const THEME_NAME = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
export function themeNameError(name) {
    if (name === 'default') {
        return '"default" is the built-in theme. Leave data-theme unset instead of naming a file default.';
    }
    if (!THEME_NAME.test(name)) {
        return `Theme name "${name}" must be kebab-case: a letter, then letters, digits, or single hyphens.`;
    }
    return null;
}
function selectorBlock(selector, mode) {
    const lines = [`${selector} {`];
    let group = '';
    for (const token of THEME_TOKENS) {
        const value = mode === 'light' ? token.light : token.dark;
        if (value === undefined)
            continue;
        if (token.group !== group) {
            group = token.group;
            lines.push(`  /* ${token.comment ?? token.group} */`);
        }
        lines.push(`  ${token.name}: ${value};`);
    }
    lines.push('  /* Fonts. Uncomment and set a stack. --font-heading falls back to --font-sans. */');
    lines.push("  /* --font-sans: 'Inter', sans-serif; */");
    lines.push("  /* --font-heading: 'Source Serif 4', serif; */");
    lines.push('}');
    return lines.join('\n');
}
/** A theme file: every token, light and dark, inside `@layer base`. */
export function renderThemeCss(name) {
    const error = themeNameError(name);
    if (error)
        throw new Error(error);
    const light = selectorBlock(`:root[data-theme='${name}']`, 'light');
    const dark = selectorBlock(`:root[data-theme='${name}'].dark`, 'dark');
    return `/*
 * Theme "${name}".
 * Import this after @tzelonpulse/dashkit/theme.css:
 *   @import './themes/${name}.css';
 * Set data-theme="${name}" on <html>. Add class "dark" on <html> for dark mode.
 * Keep the two blocks paired. A :root-only override also replaces the dark value.
 */
@layer base {
${light}

${dark}
}
`;
}
