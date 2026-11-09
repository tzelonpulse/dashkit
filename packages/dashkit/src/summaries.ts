import type { AggregateFn } from './data_source/types.ts'

const DEFAULT_LABEL: Record<AggregateFn, string> = {
  sum: 'Sum',
  avg: 'Average',
  count: 'Count',
}

/**
 * One summary on a column. `sum` and `avg` are only valid on number and
 * money columns. `count` is valid on any source column. `.state()` columns
 * are rejected by `defineResource`, because the cell value is not a column
 * the source can aggregate.
 */
export class Summarizer {
  labelText?: string

  constructor(readonly kind: AggregateFn) {}

  label(label: string): this {
    this.labelText = label
    return this
  }
}

export function sum(): Summarizer {
  return new Summarizer('sum')
}

export function avg(): Summarizer {
  return new Summarizer('avg')
}

export function count(): Summarizer {
  return new Summarizer('count')
}

function summaryLabel(summarizer: Summarizer): string {
  return summarizer.labelText ?? DEFAULT_LABEL[summarizer.kind]
}

export interface PlannedAggregate {
  alias: string
  fn: AggregateFn
  column: string
  label: string
}

/**
 * Aliases are `a0`, `a1`, ... in column order, then summarizer order.
 * They are never taken from user input.
 */
export function planAggregates(
  columns: ReadonlyArray<{ key: string; summarizers?: readonly Summarizer[] }>
): PlannedAggregate[] {
  const planned: PlannedAggregate[] = []
  for (const column of columns) {
    for (const summarizer of column.summarizers ?? []) {
      planned.push({
        alias: `a${planned.length}`,
        fn: summarizer.kind,
        column: column.key,
        label: summaryLabel(summarizer),
      })
    }
  }
  return planned
}

interface SummarizedColumn {
  key: string
  kind: string
  stateFn?: unknown
  summarizers?: readonly Summarizer[]
}

/**
 * Boot checks for `.summarize()`. `columnName` is set by sources that have
 * real columns. LucidSource throws there when the model has no such column.
 */
export function assertColumnSummaries(
  resourceName: string,
  columns: readonly {
    key: string
    kind: string
    stateFn?: unknown
    summarizers?: readonly Summarizer[]
  }[],
  columnName?: (attribute: string) => string
): void {
  for (const column of columns) {
    const summarizers = column.summarizers
    if (!summarizers || summarizers.length === 0) continue
    assertSummarizers(resourceName, column, summarizers)
    columnName?.(column.key)
  }
}

function assertSummarizers(
  resourceName: string,
  column: SummarizedColumn,
  summarizers: readonly Summarizer[]
): void {
  if (column.stateFn) {
    throw new Error(
      `defineResource("${resourceName}"): column("${column.key}").summarize() cannot run on a .state() column. The value is not a source column.`
    )
  }
  const seen = new Set<string>()
  for (const summarizer of summarizers) {
    assertSummaryKind(resourceName, column, summarizer)
    if (seen.has(summarizer.kind)) {
      throw new Error(
        `defineResource("${resourceName}"): column("${column.key}") has two ${summarizer.kind}() summarizers. Each kind can be declared once.`
      )
    }
    seen.add(summarizer.kind)
  }
}

function assertSummaryKind(
  resourceName: string,
  column: SummarizedColumn,
  summarizer: Summarizer
): void {
  if (summarizer.kind === 'count') return
  if (column.kind === 'number' || column.kind === 'money') return
  throw new Error(
    `defineResource("${resourceName}"): column("${column.key}").${summarizer.kind}() needs a number or money column, not ${column.kind}.`
  )
}
