/**
 * The token list theme.css and `make:dashkit:theme` both follow.
 * theme.css is hand-written. A unit test fails when the two drift.
 * `--radius` is light-only. Sidebar tokens reference the surface tokens
 * so today's look stays, and a literal value tints the sidebar.
 */
export type ThemeToken = {
    name: string;
    group: string;
    /** Printed once, on the first token of a group. */
    comment?: string;
    light: string;
    dark?: string;
};
export declare const THEME_TOKENS: readonly ThemeToken[];
export declare function themeNameError(name: string): string | null;
/** A theme file: every token, light and dark, inside `@layer base`. */
export declare function renderThemeCss(name: string): string;
