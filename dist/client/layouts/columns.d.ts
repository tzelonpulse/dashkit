import type { CSSProperties } from 'react';
import type { ColumnCounts } from '../../schema/types.js';
/**
 * Static classes. Tailwind v4 only generates utilities it can see as
 * literals, so the breakpoint variants live here instead of being built
 * from a column count.
 */
export declare const GRID_COLUMN_CLASS = "grid-cols-[repeat(var(--dk-cols),minmax(0,1fr))] sm:grid-cols-[repeat(var(--dk-cols-sm),minmax(0,1fr))] md:grid-cols-[repeat(var(--dk-cols-md),minmax(0,1fr))] lg:grid-cols-[repeat(var(--dk-cols-lg),minmax(0,1fr))] xl:grid-cols-[repeat(var(--dk-cols-xl),minmax(0,1fr))]";
/** Clamp a span so a wide field cannot open an extra column on a narrow grid. */
export declare const GRID_SPAN_CLASS = "[grid-column:span_min(var(--dk-span),var(--dk-cols))] sm:[grid-column:span_min(var(--dk-span),var(--dk-cols-sm))] md:[grid-column:span_min(var(--dk-span),var(--dk-cols-md))] lg:[grid-column:span_min(var(--dk-span),var(--dk-cols-lg))] xl:[grid-column:span_min(var(--dk-span),var(--dk-cols-xl))]";
/** A number is the default count. Each missing breakpoint copies the one below it. */
export declare function columnVariables(columns: number | ColumnCounts | undefined): CSSProperties;
export declare function spanProps(span: number | undefined): {
    className?: string;
    style?: CSSProperties;
};
