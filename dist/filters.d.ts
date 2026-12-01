import { type AppliedDateRange, type DataSource, type DateRangeInstant, type FilterValue, type RelationOption } from './data_source/types.ts';
import { type Indicator, type IndicatorResult } from './filter_indicators.ts';
import { type FieldDef } from './fields.ts';
import type { OptionSpec } from './schema/types.ts';
import type { FilterSpec } from './schema/table_types.ts';
/**
 * Bounds `whereIn` (and the query string) for a multi-select. Extra values
 * past this cap are dropped, in the order they arrived.
 */
export declare const MULTI_SELECT_VALUE_CAP = 50;
/**
 * URL token for `.emptyOption()`. It is not a real id. An empty
 * `filter[key]=` still means "cleared", which is why this is a word and
 * not an empty string. The token is fixed for this slice.
 */
export declare const EMPTY_RELATION_TOKEN = "_none";
type QueryFn<TValue> = (query: unknown, value: TValue) => void;
/**
 * `Q` is a contravariant brand, so a named query type is not a
 * `BaseFilter<FilterValue>`. Helpers that only read keys and values take this.
 */
type WideFilter = BaseFilter<any, never, any>;
type RelationKeyType = 'integer' | 'string';
export interface TernaryFilterOptions {
    trueLabel?: string;
    falseLabel?: string;
    placeholder?: string;
}
/**
 * Shared by every filter kind: identity, the optional callback, and the
 * chip text. Select, ternary, and relation stay on `FilterDef`. Form and
 * checkbox filters are separate subclasses. `TField` is the set of names
 * `.removeField()` accepts. It is `never` when the filter has no fields.
 */
export declare class BaseFilter<TValue, Q, TField extends string = never> {
    readonly type: 'select' | 'ternary' | 'relation' | 'form' | 'checkbox';
    readonly key: string;
    /**
     * Contravariant brand. A filter that never names `Q` stays `unknown` and
     * is accepted by every source. A named `Q` has to be that source's query.
     * Not set and not read at runtime.
     */
    readonly __acceptQuery: (query: Q) => void;
    labelText?: string;
    defaultValue?: TValue;
    /** Stored wide so ListParams can carry it without a Lucid type. */
    queryFn?: QueryFn<FilterValue>;
    /** Static chip text. Set by `.indicator()`. Cleared by `.indicateUsing()`. */
    indicatorLabel?: string;
    /**
     * Custom chips. Set by `.indicateUsing()`. Cleared by `.indicator()`.
     * Stored wide; the public method is typed with `TValue` and `TField`.
     */
    indicatorFn?: (data: unknown, indicate: (label: string) => Indicator<string>) => IndicatorResult;
    /** Field names a chip may clear. Empty unless the filter declared fields. */
    indicatorFields: readonly string[];
    constructor(type: 'select' | 'ternary' | 'relation' | 'form' | 'checkbox', key: string);
    label(label: string): this;
    /**
     * Static chip text, used when the filter is active. Replaces the
     * generated label and any `.indicateUsing()` callback.
     */
    indicator(label: string): this;
    /**
     * Builds the chips from the filter's data. Falsy entries are dropped.
     * `indicate(...).removeField(name)` only accepts `TField`. A name that
     * is not a declared field throws when the table is built.
     */
    indicateUsing(fn: (data: TValue, indicate: (label: string) => Indicator<TField>) => IndicatorResult): this;
}
/**
 * Select, ternary, and relation. `.multiple()` narrows the value to
 * `string[]` and `.query()` is typed with that value, so a callback does
 * not need a cast. Invalid `.default()` / `.multiple()` / `.options()`
 * calls throw before they change the definition.
 *
 * A relation filter's default query is `where` / `whereIn`, or
 * `whereNull` plus `orWhereIn` when `.emptyOption()` is selected. A custom
 * `.query()` replaces that callback and receives the values as parsed,
 * `_none` included.
 */
export declare class FilterDef<TValue extends FilterValue = FilterValue, Q = unknown> extends BaseFilter<TValue, Q, never> {
    optionsList: OptionSpec[];
    isMultiple: boolean;
    isSearchable: boolean;
    isPreload: boolean;
    trueLabelText: string;
    falseLabelText: string;
    placeholderText: string;
    /** Set by `.emptyOption()`. Undefined means the filter has no empty option. */
    emptyOptionLabel?: string;
    optionLabelFn?: (record: any) => string;
    optionsQueryFn?: (query: unknown) => void;
    /**
     * Stamped from the source's relation config every time the resource's
     * filters are read. Defaults to integer, which is Lucid's increment key.
     */
    relationKeyType: RelationKeyType;
    constructor(type: 'select' | 'ternary' | 'relation', key: string);
    /**
     * Static options. Select values that are not in this list are dropped
     * when the query string is parsed, and a default must be one of them.
     * Relation filters load options from the source, so this throws.
     */
    options(options: OptionSpec[]): this;
    /** Select and relation. Narrows the value (and `.query()` / `.default()`) to `string[]`. */
    multiple(): FilterDef<string[], Q>;
    /** Relation only. The dropdown searches `GET /:resource/filter-rel/:key?q=`. */
    searchable(): this;
    /** Relation only. The first page of options is embedded in the table schema. */
    preload(): this;
    /**
     * Relation only. Adds a choice that matches rows whose foreign key is
     * null. The URL value is `_none`, which is reserved for every key type.
     * A real id equal to that token cannot be selected.
     */
    emptyOption(label?: string): this;
    /**
     * Relation only. Requires `supportsLookupCallbacks` on the source.
     * Labels the dropdown and the chip.
     */
    optionLabel(fn: (record: any) => string): this;
    /**
     * Relation only. Requires `supportsLookupCallbacks` on the source.
     * Scopes the options lookup against the related model, not the resource's
     * query type, so `RelatedQ` is not checked against `QueryOf`. Pass
     * `LucidQuery<typeof Related>`. An omitted argument is `unknown`, not `any`.
     */
    optionsQuery<RelatedQ = unknown>(fn: (query: RelatedQ) => void): this;
    /**
     * Callback for this filter. `NextQ` defaults to this filter's `Q`.
     * `FilterBuilder` sets `Q` to the resource's query, so an inline callback
     * needs no annotation. The global `filter` export leaves `Q` as `unknown`;
     * pass `LucidQuery<typeof Model>` there. LucidSource runs the callback
     * inside its own `where` group. ApiSource ignores it and forwards the value.
     * On a relation filter this replaces the generated `whereNull` / `whereIn`.
     */
    query<NextQ = Q>(fn: (query: NextQ, value: TValue) => void): FilterDef<TValue, NextQ>;
    /** Applied when the query string does not mention this key. An empty value clears it. */
    default(value: TValue): this;
    private assertRelation;
}
/**
 * A one-click boolean filter. `.query()` runs only when the box is on, and
 * the callback takes no value. `.toggle()` changes the control, not the value.
 */
export declare class CheckboxFilter<Q = unknown> extends BaseFilter<boolean, Q, never> {
    isToggle: boolean;
    constructor(key: string);
    toggle(): this;
    /**
     * Runs only when the box is checked. `NextQ` defaults to this filter's
     * `Q`, so inside `defineResource` the callback needs no annotation.
     */
    query<NextQ = Q>(fn: (query: NextQ) => void): CheckboxFilter<NextQ>;
    /** Applied when the URL does not mention this key. An empty value clears it. */
    default(value: boolean): this;
}
export type FilterFieldType = 'text' | 'number' | 'select' | 'date' | 'checkbox';
export type FilterField = FieldDef<FilterFieldType, string>;
/** Coerced form-filter data. Every declared key is present; a missing value is `null`. */
export type DataOf<F extends readonly FilterField[]> = {
    [Item in F[number] as Item['key']]: Item['type'] extends 'number' ? number | null : Item['type'] extends 'checkbox' ? boolean | null : string | null;
};
type FormData = Record<string, string | number | boolean | null>;
export type DateRangeData = {
    from: string | null;
    until: string | null;
};
export interface DateRangeOptions {
    /** Compare the exact timestamps. The default is a half-open day range. */
    time?: boolean;
    /** Database column. Defaults to the filter key. */
    column?: string;
}
/** Instant in the requested zone. The source formats it for the dialect. */
export type DateBound = DateRangeInstant;
/**
 * The app timezone is the process `TZ` variable (Adonis `.env` `TZ`).
 * Datetime cells still format in the browser; this is the zone used to
 * turn a date into a day boundary. An unset or unknown zone is UTC.
 */
export declare function appTimeZone(): string;
/**
 * Half-open day bounds in `zone`: `from` is `>= startOfDay(from)` and
 * `until` is `< startOfDay(until + 1 day)`. `{ time: true }` is exact
 * `>=` and `<=` in that same zone. An invalid timestamp is omitted. A
 * later `from` than `until` is not swapped. The result is an instant.
 * Dialect formatting belongs to the source.
 */
export declare function dateRangeBounds(data: DateRangeData, options: {
    time: boolean;
    zone: string;
}): {
    from?: DateBound;
    until?: DateBound;
};
/**
 * A filter made of form fields. `.query()` receives every declared field,
 * already coerced, with `null` where the URL had no value.
 */
export declare class FormFilter<TData extends FormData, Q = unknown> extends BaseFilter<TData, Q, Extract<keyof TData, string>> {
    readonly fields: readonly FilterField[];
    /**
     * Set by `dateRange()`. When there is no custom `.query()`, the source
     * applies this range. Chips read `time` for the label.
     */
    range: {
        column: string;
        time: boolean;
    } | null;
    constructor(key: string, fields: readonly FilterField[]);
    /**
     * `NextQ` defaults to this filter's `Q`. Inside `defineResource` the
     * callback needs no annotation, and `data` is inferred from the fields.
     */
    query<NextQ = Q>(fn: (query: NextQ, data: TData) => void): FormFilter<TData, NextQ>;
}
/** Factories whose `.query()` callback is typed as `Q`. */
export interface FilterBuilder<Q> {
    select(key: string): FilterDef<string, Q>;
    ternary(key: string, options?: TernaryFilterOptions): FilterDef<boolean, Q>;
    relation(key: string): FilterDef<string, Q>;
    checkbox(key: string): CheckboxFilter<Q>;
    form<const F extends readonly FilterField[]>(key: string, fields: F): FormFilter<DataOf<F>, Q>;
    dateRange(key: string, options?: DateRangeOptions): FormFilter<DateRangeData, Q>;
}
/**
 * `Q` is `unknown`. Use this for a filter declared outside `defineResource`,
 * and pass `LucidQuery` to `.query()` when the callback needs a builder.
 * Inside `defineResource`, take the `filter` argument instead: its `Q` is
 * the resource's source.
 */
export declare const filter: FilterBuilder<unknown>;
export interface ParsedFilters {
    /** Values for the data source. Cleared and rejected keys are absent. */
    values: Record<string, FilterValue>;
    /**
     * Echoed on `TableSchema.filters`. A cleared key is `''` so the client can
     * send it back and keep a default from returning. Rejected values are absent.
     */
    echo: Record<string, FilterValue>;
    /** Callbacks for applied keys that declared `.query()`. */
    filterQueries?: Record<string, (query: unknown, value: FilterValue) => void>;
    /**
     * Date ranges with no custom `.query()`. The source applies these.
     * A custom `.query()` omits the key and receives the raw value.
     */
    dateRanges?: Record<string, AppliedDateRange>;
}
export interface ResolvedRelationFilters {
    /** Labels for ids that survived the lookup, keyed by filter key then id. */
    selectedLabels: Record<string, Record<string, string>>;
    /** First page of options for filters that called `.preload()`. */
    preloaded: Record<string, RelationOption[]>;
}
/** A query-string object of filter values. Anything else is "no filter input". */
export declare function rawFilterBag(value: unknown): Record<string, unknown> | null;
/**
 * Allow-list and coerce raw query input. `raw` is whatever the query parser
 * produced (`string`, array, or an index-object). Keys that are not declared
 * filters are ignored. A missing key uses the default; a present empty value
 * means the user cleared it.
 *
 * Relation values are shape-checked here and nothing else: a string or a
 * list of strings, the `_none` token when `.emptyOption()` is set, the
 * 50-value cap, and the relation key type. Existence and `.optionsQuery()`
 * scope are `resolveRelationFilters`, which runs before `list()`.
 */
export declare function parseFilterInput(defs: WideFilter[], raw: Record<string, unknown> | null | undefined): ParsedFilters;
/**
 * One lookup per relation filter that has selected ids, plus one capped
 * query per preloaded filter. Both run together, and both finish before
 * `list()`, because a missing or out-of-scope id is removed from `values`
 * and from the echo. `null` from `optionLabels` means the source cannot
 * check the id. The value stays, and the client shows the picked label
 * or the raw id.
 */
export interface LookupLogger {
    error(data: unknown, message?: string): void;
}
export declare function resolveRelationFilters(defs: WideFilter[], parsed: ParsedFilters, source: DataSource<any>, logger?: LookupLogger): Promise<ResolvedRelationFilters>;
export interface FilterSpecContext {
    optionsUrl?: string;
    selectedLabels?: Record<string, string>;
    preloadedOptions?: RelationOption[];
}
export declare function toFilterSpec(wide: WideFilter, context?: FilterSpecContext): FilterSpec;
/**
 * Copy each relation filter's key type off the source. `filters()` builds
 * new definitions on every call, so this has to run every time, not only
 * when the resource is defined.
 */
export declare function stampRelationFilters(defs: WideFilter[], source: DataSource<any>): WideFilter[];
/**
 * Duplicate keys, ApiSource reserved names, relation config, and defaults
 * that would not survive parsing. Called from `defineResource` so a bad
 * resource fails when it is defined. A throw leaves every filter as the
 * failing call left it.
 */
export declare function assertResourceFilters(defs: WideFilter[], source: DataSource<any>): void;
/** Strict calendar date, or a full ISO datetime when `time` is set. Invalid dates are dropped. */
export declare function parseFilterDate(value: string, time: boolean): string | undefined;
export {};
