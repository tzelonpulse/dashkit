import type { AggregateFn } from './data_source/types.ts';
/**
 * One summary on a column. `sum` and `avg` are only valid on number and
 * money columns. `count` is valid on any source column. `.state()` columns
 * are rejected by `defineResource`, because the cell value is not a column
 * the source can aggregate.
 */
export declare class Summarizer {
    readonly kind: AggregateFn;
    labelText?: string;
    constructor(kind: AggregateFn);
    label(label: string): this;
}
export declare function sum(): Summarizer;
export declare function avg(): Summarizer;
export declare function count(): Summarizer;
export interface PlannedAggregate {
    alias: string;
    fn: AggregateFn;
    column: string;
    label: string;
}
/**
 * Aliases are `a0`, `a1`, ... in column order, then summarizer order.
 * They are never taken from user input.
 */
export declare function planAggregates(columns: ReadonlyArray<{
    key: string;
    summarizers?: readonly Summarizer[];
}>): PlannedAggregate[];
/**
 * Boot checks for `.summarize()`. `columnName` is set by sources that have
 * real columns. LucidSource throws there when the model has no such column.
 */
export declare function assertColumnSummaries(resourceName: string, columns: readonly {
    key: string;
    kind: string;
    stateFn?: unknown;
    summarizers?: readonly Summarizer[];
}[], columnName?: (attribute: string) => string): void;
