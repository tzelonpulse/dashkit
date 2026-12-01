import type { BooleanStateColors } from './shared/column_format.ts';
import { type JsonObject } from './shared/json.ts';
import type { ComponentPropsOf, CustomComponentName, CustomEntries, CustomFields } from '@tzelonpulse/dashkit/types';
import type { ColumnCounts, OptionSpec } from './schema/types.ts';
export type GetFn = (key: string) => unknown;
export type VisiblePredicate = (get: GetFn) => boolean;
export type FieldType = 'text' | 'number' | 'textarea' | 'select' | 'date' | 'datetime' | 'relation-select' | 'file' | 'checkbox' | 'toggle' | 'radio' | 'checkbox-list' | 'hidden' | 'custom';
/**
 * Chainable definition for a single field. This is pure data + server-side
 * closures — nothing here ships to the browser.
 */
export declare class FieldDef<T extends FieldType = FieldType, N extends string = string> {
    readonly type: T;
    readonly key: N;
    labelText?: string;
    spanValue?: number;
    isReactive: boolean;
    optionsList?: OptionSpec[];
    visiblePredicate?: VisiblePredicate;
    isSearchable: boolean;
    minCharsValue: number;
    debounceMsValue: number;
    acceptList?: string[];
    maxSizeKbValue?: number;
    /** Used by form filters. Forms ignore it. */
    defaultValue?: unknown;
    /** Date fields inside `filter.dateRange({ time: true })` accept a full ISO value. */
    acceptsTime: boolean;
    /** Set by `field.custom` / `entry.custom`. Not a built-in type name. */
    componentName?: string;
    /** Plain JSON. Never spread onto the node. */
    customProps?: JsonObject;
    /** View page only. Create and edit omit the node. */
    viewOnly: boolean;
    /** View-page value. Synchronous and plain JSON. Not used on create or edit. */
    stateFn?: (row: any) => unknown;
    isNullable: boolean;
    trueLabelText?: string;
    falseLabelText?: string;
    nullLabelText?: string;
    booleanColors?: BooleanStateColors;
    constructor(type: T, key: N);
    /** Per-field default for a form filter. An empty URL value still clears it. */
    default(value: unknown): this;
    label(label: string): this;
    span(span: number): this;
    reactive(): this;
    options(options: OptionSpec[]): this;
    /** Server-side predicate, evaluated per render — never shipped to the client. */
    visibleWhen(predicate: VisiblePredicate): this;
    /** relation-select: enable free-text search against source.options() */
    searchable(): this;
    minChars(count: number): this;
    debounceMs(ms: number): this;
    /** file: accepted mime types, e.g. ['image/png', 'image/jpeg'] */
    accept(mimes: string[]): this;
    /** file: client-side size hint; the server enforces its own limit */
    maxSizeKb(kb: number): this;
    /**
     * View-page value, from the raw source row. Create and edit keep the
     * serialized field value. The function runs once per record, in memory.
     */
    state(fn: (row: any) => unknown): this;
    /** Checkbox and toggle: submit true, false, or null. */
    nullable(): this;
    trueLabel(label: string): this;
    falseLabel(label: string): this;
    nullLabel(label: string): this;
    colors(colors: BooleanStateColors): this;
    private assertBooleanField;
}
export interface SectionDef {
    kind: 'section';
    key: string;
    label: string;
    columns?: number | ColumnCounts;
    children: FormDef[];
}
export interface TabDef {
    kind: 'tab';
    key: string;
    label: string;
    icon?: string;
    badge?: string | number;
    children: FormDef[];
}
export interface TabsDef {
    kind: 'tabs';
    /** Set only when the caller passed `{ key }`. A keyless tabs def stays unset. */
    key?: string;
    children: TabDef[];
}
export interface GridDef {
    kind: 'grid';
    key: string;
    columns: ColumnCounts;
    children: FormDef[];
}
export interface FieldsetDef {
    kind: 'fieldset';
    key: string;
    label: string;
    columns?: number | ColumnCounts;
    children: FormDef[];
}
/**
 * Variable-length nested sub-form (§10). Its value is a clean indexed array
 * of row objects; row identity lives client-side only (sidecar keys).
 */
export declare class RepeaterDef {
    readonly key: string;
    readonly children: FormDef[];
    labelText?: string;
    minValue: number;
    maxValue?: number;
    isReorderable: boolean;
    itemLabelSpec?: {
        field: string;
        fallback: string;
    };
    constructor(key: string, children: FormDef[]);
    label(label: string): this;
    min(count: number): this;
    max(count: number): this;
    reorderable(): this;
    /** Which child field supplies the row title, with a fallback text */
    itemLabel(fieldKey: string, fallback: string): this;
}
export declare function repeater(key: string, children: FormDef[]): RepeaterDef;
export type FormDef = FieldDef | SectionDef | RepeaterDef | TabsDef | GridDef | FieldsetDef;
export declare const field: {
    text: <const N extends string>(name: N) => FieldDef<"text", N>;
    number: <const N extends string>(name: N) => FieldDef<"number", N>;
    textarea: <const N extends string>(name: N) => FieldDef<"textarea", N>;
    select: <const N extends string>(name: N) => FieldDef<"select", N>;
    date: <const N extends string>(name: N) => FieldDef<"date", N>;
    datetime: <const N extends string>(name: N) => FieldDef<"datetime", N>;
    relation: <const N extends string>(name: N) => FieldDef<"relation-select", N>;
    file: <const N extends string>(name: N) => FieldDef<"file", N>;
    checkbox: <const N extends string>(name: N) => FieldDef<"checkbox", N>;
    toggle: <const N extends string>(name: N) => FieldDef<"toggle", N>;
    radio: <const N extends string>(name: N) => FieldDef<"radio", N>;
    checkboxList: <const N extends string>(name: N) => FieldDef<"checkbox-list", N>;
    /** No visual input — the value rides form state and submits as-is */
    hidden: <const N extends string>(name: N) => FieldDef<"hidden", N>;
    /**
     * Registered input. `component` is a name in `CustomFields`, not a built-in
     * `type`. Props stay under `props` and must be plain JSON.
     */
    custom: <K extends CustomComponentName<CustomFields>, const N extends string>(component: K, key: N, props: ComponentPropsOf<CustomFields, K & string>) => FieldDef<"custom", N>;
};
/**
 * View-page entries. A custom entry is omitted from create and edit.
 * Built-in fields in `form()` are the view entries for those keys; call
 * `.state()` on them when the view value is not the serialized field.
 */
export declare const entry: {
    custom: <K extends CustomComponentName<CustomEntries>, const N extends string = K>(component: K, key?: N, props?: ComponentPropsOf<CustomEntries, K & string>) => FieldDef<"custom", N>;
};
export declare function section(label: string, options: {
    key?: string;
    columns?: number | ColumnCounts;
}, children: FormDef[]): SectionDef;
/** Only `tab()` values. A tab cannot be declared outside `tabs()`. */
export declare function tabs(children: TabDef[], options?: {
    key?: string;
}): TabsDef;
export declare function tab(label: string, children: FormDef[], options?: {
    key?: string;
    icon?: string;
    badge?: string | number;
}): TabDef;
export declare function grid(options: {
    columns: ColumnCounts;
    key?: string;
}, children: FormDef[]): GridDef;
export declare function fieldset(label: string, children: FormDef[], options?: {
    key?: string;
    columns?: number | ColumnCounts;
}): FieldsetDef;
export declare function humanize(key: string): string;
