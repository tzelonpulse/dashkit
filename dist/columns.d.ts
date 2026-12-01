import type { IconName } from 'lucide-react/dynamic.js';
import type { BadgeColumnFormat, BooleanColumnFormat, ColumnColor, ColumnColorName, ColumnKind, IconColumnFormat, ImageColumnFormat, MoneyColumnFormat, NumberColumnFormat } from './schema/table_types.ts';
import { type JsonObject } from './shared/json.ts';
import type { Summarizer } from './summaries.ts';
import type { ComponentPropsOf, CustomColumns, CustomComponentName } from '@tzelonpulse/dashkit/types';
export type { BadgeColumnFormat, ColumnColor, ColumnColorName, ColumnKind, IconColumnFormat, ImageColumnFormat, MoneyColumnFormat, NumberColumnFormat, };
export type { IconName };
/**
 * The one Lucide name check. `.icon()` and `defineResource` both call it,
 * so there is a single `iconNames` set. `suffix` sits between the name and
 * the period (` for value "public"`).
 */
export declare function assertIconName(name: string, where: string, suffix?: string): void;
export declare function assertColumnColor(color: string, where: string, suffix?: string): void;
export type ColumnFormat = BadgeColumnFormat | BooleanColumnFormat | NumberColumnFormat | MoneyColumnFormat | IconColumnFormat | ImageColumnFormat;
/**
 * What a column is. Kind setters replace the whole spec, so the last call
 * wins and `format` always matches `kind`.
 */
export type ColumnSpec = {
    kind: 'text';
} | {
    kind: 'datetime';
} | {
    kind: 'boolean';
    format?: BooleanColumnFormat;
} | {
    kind: 'custom';
    component: string;
    props: JsonObject;
} | {
    kind: 'badge';
    format?: BadgeColumnFormat;
} | {
    kind: 'number';
    format: NumberColumnFormat;
} | {
    kind: 'money';
    format: MoneyColumnFormat;
} | {
    kind: 'icon';
    format: IconColumnFormat;
} | {
    kind: 'image';
    format: ImageColumnFormat;
};
/**
 * Chainable definition for one table column — pure data, like FieldDef.
 * Kind setters are exclusive: the last one wins and replaces `format`.
 */
export declare class ColumnDef {
    readonly key: string;
    labelText?: string;
    isSortable: boolean;
    /** Set only by `.sortable('sourceKey')`. A `.state()` column has no default. */
    sortSourceKey?: string;
    /** Per-row value from the raw source row. Not copied onto the column. */
    stateFn?: (row: any) => unknown;
    spec: ColumnSpec;
    /**
     * Set by `.toggleable()`. Copied onto the column. The name is not
     * `toggleable`, because that is the method.
     */
    toggleableSpec?: {
        hiddenByDefault: boolean;
    };
    /** Set by `.summarize()`. Not copied onto the column. */
    summarizers?: Summarizer[];
    constructor(key: string);
    get kind(): ColumnKind;
    get format(): ColumnFormat | undefined;
    label(label: string): this;
    /**
     * Clickable header. A `.state()` column has to name the source key,
     * because the cell value is not a column the source can sort.
     */
    sortable(sourceKey?: string): this;
    /**
     * Cell value for each row of the current page. Synchronous plain JSON.
     * It does not run a query. `.sortable()` with no key throws.
     */
    state(fn: (row: any) => unknown): this;
    badge(options?: {
        colors?: Record<string, ColumnColor>;
    }): this;
    boolean(): this;
    trueLabel(label: string): this;
    falseLabel(label: string): this;
    nullLabel(label: string): this;
    colors(colors: {
        true?: ColumnColor;
        false?: ColumnColor;
        null?: ColumnColor;
    }): this;
    /**
     * Registered cell. `component` is a name in `CustomColumns`, not a built-in
     * kind. Props are stored once on the column.
     */
    custom<K extends CustomComponentName<CustomColumns>>(component: K, props?: ComponentPropsOf<CustomColumns, K & string>): this;
    number(options?: {
        decimals?: number;
        locale?: string;
    }): this;
    money(currency: string, options?: {
        locale?: string;
    }): this;
    icon(options: {
        map: Record<string, IconName>;
        colors?: Record<string, ColumnColor>;
    }): this;
    /**
     * Thumbnail. `size` defaults to 40 and `rounded` to false
     * (`DEFAULT_IMAGE_FORMAT`). The server resolves stored keys to file URLs
     * in `buildTable`; this only records how the client should draw the image.
     */
    image(options?: {
        size?: number;
        rounded?: boolean;
    }): this;
    dateTime(): this;
    /**
     * Summaries over the filtered query, not the current page. `sum` and
     * `avg` require `.number()` or `.money()`. Two summarizers of the same
     * kind throw from `defineResource`. A `.state()` column throws too.
     */
    summarize(summarizers: Summarizer[]): this;
    /**
     * The user may hide this column. The server still sends it. Omitted
     * `hiddenByDefault` starts visible. Visibility is stored in the browser.
     */
    toggleable(options?: {
        hiddenByDefault?: boolean;
    }): this;
    private withBooleanFormat;
}
export declare function column(key: string): ColumnDef;
