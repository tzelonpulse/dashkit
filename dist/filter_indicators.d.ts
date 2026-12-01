import type { FilterValue } from './data_source/types.ts';
import type { FilterIndicator } from './schema/table_types.ts';
import type { OptionSpec } from './schema/types.ts';
export type { FilterIndicator };
export type IndicatorResult = string | Indicator | Array<Indicator | false | null | undefined> | null | false | undefined;
/**
 * Built by `indicator()` and by the typed callback passed to
 * `.indicateUsing()`. The global helper accepts any field name. The
 * callback's helper only accepts keys of that filter's data.
 */
export declare class Indicator<TField extends string = string> {
    readonly label: string;
    removeFieldName?: TField;
    isRemovable: boolean;
    constructor(label: string);
    removeField(name: TField): this;
    removable(removable: boolean): this;
}
/** Untyped convenience. Prefer the `indicator` argument of `.indicateUsing()`. */
export declare function indicator(label: string): Indicator<string>;
/**
 * What `buildFilterIndicators` reads. Filter classes satisfy this. The
 * helper does not import them, so the DSL file can call it without a cycle.
 */
export interface IndicatorFilter {
    key: string;
    type: string;
    labelText?: string;
    indicatorLabel?: string;
    indicatorFn?: (data: unknown, indicate: (label: string) => Indicator<string>) => IndicatorResult;
    indicatorFields: readonly string[];
    optionsList?: OptionSpec[];
    trueLabelText?: string;
    falseLabelText?: string;
    emptyOptionLabel?: string;
}
export interface IndicatorState {
    values: Record<string, FilterValue>;
    echo: Record<string, FilterValue>;
}
/**
 * Chip text for one request. No queries: labels come from the parsed
 * state and the relation lookup that already ran. A throw inside
 * `indicateUsing` is not caught.
 */
export declare function buildFilterIndicators(defs: readonly IndicatorFilter[], parsed: IndicatorState, relationLabels: Record<string, Record<string, string>>, emptyToken: string): FilterIndicator[];
