const DEFAULT_LABEL = {
    sum: 'Sum',
    avg: 'Average',
    count: 'Count',
};
/**
 * One summary on a column. `sum` and `avg` are only valid on number and
 * money columns. `count` is valid on any source column. `.state()` columns
 * are rejected by `defineResource`, because the cell value is not a column
 * the source can aggregate.
 */
export class Summarizer {
    kind;
    labelText;
    constructor(kind) {
        this.kind = kind;
    }
    label(label) {
        this.labelText = label;
        return this;
    }
}
export function sum() {
    return new Summarizer('sum');
}
export function avg() {
    return new Summarizer('avg');
}
export function count() {
    return new Summarizer('count');
}
function summaryLabel(summarizer) {
    return summarizer.labelText ?? DEFAULT_LABEL[summarizer.kind];
}
/**
 * Aliases are `a0`, `a1`, ... in column order, then summarizer order.
 * They are never taken from user input.
 */
export function planAggregates(columns) {
    const planned = [];
    for (const column of columns) {
        for (const summarizer of column.summarizers ?? []) {
            planned.push({
                alias: `a${planned.length}`,
                fn: summarizer.kind,
                column: column.key,
                label: summaryLabel(summarizer),
            });
        }
    }
    return planned;
}
/**
 * Boot checks for `.summarize()`. `columnName` is set by sources that have
 * real columns. LucidSource throws there when the model has no such column.
 */
export function assertColumnSummaries(resourceName, columns, columnName) {
    for (const column of columns) {
        const summarizers = column.summarizers;
        if (!summarizers || summarizers.length === 0)
            continue;
        assertSummarizers(resourceName, column, summarizers);
        columnName?.(column.key);
    }
}
function assertSummarizers(resourceName, column, summarizers) {
    if (column.stateFn) {
        throw new Error(`defineResource("${resourceName}"): column("${column.key}").summarize() cannot run on a .state() column. The value is not a source column.`);
    }
    const seen = new Set();
    for (const summarizer of summarizers) {
        assertSummaryKind(resourceName, column, summarizer);
        if (seen.has(summarizer.kind)) {
            throw new Error(`defineResource("${resourceName}"): column("${column.key}") has two ${summarizer.kind}() summarizers. Each kind can be declared once.`);
        }
        seen.add(summarizer.kind);
    }
}
function assertSummaryKind(resourceName, column, summarizer) {
    if (summarizer.kind === 'count')
        return;
    if (column.kind === 'number' || column.kind === 'money')
        return;
    throw new Error(`defineResource("${resourceName}"): column("${column.key}").${summarizer.kind}() needs a number or money column, not ${column.kind}.`);
}
