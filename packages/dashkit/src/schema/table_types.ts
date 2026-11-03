import type {
  BadgeColumnFormat,
  IconColumnFormat,
  ImageColumnFormat,
  MoneyColumnFormat,
  NumberColumnFormat,
} from '../columns.ts'
import type { FilterValue } from '../data_source/types.ts'
import type { ActionSpec, OptionSpec } from './types.ts'

/**
 * Discriminated on `type`. A single select echoes a string. `.multiple()`
 * echoes a string[]. A ternary echoes a boolean. `default` is present only
 * when the filter declared one.
 */
export type FilterSpec =
  | {
      type: 'select'
      key: string
      label: string
      options: OptionSpec[]
      multiple: boolean
      default?: string | string[]
    }
  | {
      type: 'ternary'
      key: string
      label: string
      trueLabel: string
      falseLabel: string
      placeholder: string
      default?: boolean
    }

interface TableColumnBase {
  key: string
  label: string
  sortable: boolean
}

/**
 * Discriminated on `kind`. `text`, `badge`, `datetime`, and `boolean` are
 * valid without `format` (badge may carry a color map). `number`, `money`,
 * `icon`, and `image` always carry `format`. Image `size` defaults to 40
 * and `rounded` to false when the resource omits them.
 */
export type TableColumn =
  | (TableColumnBase & { kind: 'text' })
  | (TableColumnBase & { kind: 'datetime' })
  | (TableColumnBase & { kind: 'boolean' })
  | (TableColumnBase & { kind: 'badge'; format?: BadgeColumnFormat })
  | (TableColumnBase & { kind: 'number'; format: NumberColumnFormat })
  | (TableColumnBase & { kind: 'money'; format: MoneyColumnFormat })
  | (TableColumnBase & { kind: 'icon'; format: IconColumnFormat })
  | (TableColumnBase & { kind: 'image'; format: ImageColumnFormat })

export interface RowAbilities {
  view: boolean
  update: boolean
  delete: boolean
}

export interface TableRow {
  /** The record identifier (resource.idKey), regardless of transformer output */
  id: string | number
  /** Serialized cell values keyed by column key. Abilities never live in here. */
  values: Record<string, unknown>
  /** Per-record UI truth. A read-only table forces every flag false. */
  abilities: RowAbilities
  /** Names of row actions allowed for THIS record. Empty when read-only. */
  actions: string[]
}

export interface TableSchema {
  resource: string
  columns: TableColumn[]
  rows: TableRow[]
  pagination: {
    page: number
    perPage: number
    total: number
    lastPage: number
  }
  /** Applied sort, echoed back — null when none (or when rejected) */
  sort: { key: string; dir: 'asc' | 'desc' } | null
  search: string | null
  /**
   * Applied filter values, echoed back (only keys defined as filters).
   * `''` means the user cleared that key, so a default stays off. It is not
   * applied to the source.
   */
  filters: Record<string, FilterValue>
  meta: {
    idKey: string
    urls: { index: string; create: string }
    /**
     * Table-level hints. `create` hides New. `update` / `delete` mean the
     * table is not read-only — a row may still deny them. Per-row truth
     * is `TableRow.abilities`.
     */
    abilities: Record<string, boolean>
    /** Row actions — confirm-style only (form actions need a record in scope) */
    actions: ActionSpec[]
    /** Actions operating on the row selection */
    bulkActions: ActionSpec[]
    filters: FilterSpec[]
    /**
     * Present when this table is embedded on an owner page. Visits go to
     * `url` with the table state nested under `query` (?rel[page]=…).
     */
    embed?: { url: string; query: string; relation: string }
  }
}
