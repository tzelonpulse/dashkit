export type ColumnKind = 'text' | 'badge' | 'datetime'

/**
 * Chainable definition for one table column — pure data, like FieldDef.
 */
export class ColumnDef {
  labelText?: string
  isSortable = false
  kind: ColumnKind = 'text'

  constructor(readonly key: string) {}

  label(label: string): this {
    this.labelText = label
    return this
  }

  sortable(): this {
    this.isSortable = true
    return this
  }

  badge(): this {
    this.kind = 'badge'
    return this
  }

  dateTime(): this {
    this.kind = 'datetime'
    return this
  }
}

export function column(key: string): ColumnDef {
  return new ColumnDef(key)
}
