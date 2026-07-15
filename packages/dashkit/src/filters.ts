import type { OptionSpec } from './schema/types.ts'

/**
 * Table filter definition — like ListParams, a filter is INTENT: each
 * DataSource interprets applied values its own way (Lucid → where clauses,
 * API → upstream query params).
 */
export class FilterDef {
  labelText?: string
  optionsList: OptionSpec[] = []

  constructor(
    readonly type: 'select',
    readonly key: string
  ) {}

  label(label: string): this {
    this.labelText = label
    return this
  }

  options(options: OptionSpec[]): this {
    this.optionsList = options
    return this
  }
}

export const filter = {
  select: (key: string) => new FilterDef('select', key),
}
