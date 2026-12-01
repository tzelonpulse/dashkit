import type { IconName } from 'lucide-react/dynamic.js';
import type { AggregateFn, FilterValue, RelationOption } from '../data_source/types.ts';
import type { BooleanStateColors, BooleanStateLabels, MoneyColumnFormat, NumberColumnFormat } from '../shared/column_format.ts';
import type { JsonObject } from '../shared/json.ts';
import type { ActionSpec, FieldNode, OptionSpec } from './types.ts';
export type { MoneyColumnFormat, NumberColumnFormat };
/**
 * One active-filter chip. Computed on the server. `removeField` clears
 * only that field of a form filter. `removable: false` has no remove
 * button; Reset still clears it.
 */
export interface FilterIndicator {
    filter: string;
    label: string;
    removeField?: string;
    removable: boolean;
}
/**
 * Resolved on the server, and only when `pagination.total === 0`.
 * `description` and `icon` are the resource's copy, and only for `empty`.
 * The client draws this object and does not choose a variant.
 */
export interface TableEmptyState {
    variant: 'empty' | 'filtered';
    heading: string;
    description?: string;
    icon?: IconName;
}
export type ColumnKind = 'text' | 'badge' | 'datetime' | 'boolean' | 'number' | 'money' | 'icon' | 'image' | 'custom';
export interface BooleanColumnFormat extends BooleanStateLabels {
    colors?: BooleanStateColors;
}
/**
 * Named colors for badge and icon columns. These are not Badge variant
 * names: `gray` renders with the current secondary badge, and an unmapped
 * value does too. A `#rgb` or `#rrggbb` hex is also allowed.
 */
export type ColumnColorName = 'gray' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
export type ColumnColor = ColumnColorName | `#${string}`;
export interface BadgeColumnFormat {
    colors?: Record<string, ColumnColor>;
}
export interface IconColumnFormat {
    map: Record<string, IconName>;
    colors?: Record<string, ColumnColor>;
}
export interface ImageColumnFormat {
    size: number;
    rounded: boolean;
}
/**
 * Discriminated on `type`. A single select echoes a string. `.multiple()`
 * echoes a string[]. A ternary echoes a boolean. A relation echoes a string
 * or a string[], same as select, and `_none` is the empty-relation token.
 * `default` is present only when the filter declared one.
 */
export type FilterSpec = {
    type: 'select';
    key: string;
    label: string;
    options: OptionSpec[];
    multiple: boolean;
    default?: string | string[];
} | {
    type: 'ternary';
    key: string;
    label: string;
    trueLabel: string;
    falseLabel: string;
    placeholder: string;
    default?: boolean;
} | {
    type: 'form';
    key: string;
    label: string;
    /** Existing field nodes. The filter popover renders them with the field resolver. */
    fields: FieldNode[];
} | {
    type: 'dateRange';
    key: string;
    label: string;
    /** Exact timestamps instead of a half-open day range. */
    time: boolean;
    fields: FieldNode[];
} | {
    type: 'checkbox';
    key: string;
    label: string;
    /** `.toggle()` renders a switch. The value is still a boolean. */
    toggle: boolean;
    default?: boolean;
} | {
    type: 'relation';
    key: string;
    label: string;
    multiple: boolean;
    searchable: boolean;
    preload: boolean;
    emptyOption?: {
        label: string;
    };
    /** `GET /:resource/filter-rel/:key` */
    optionsUrl: string;
    /** Present only when the filter called `.preload()`. Capped at 20. */
    options?: RelationOption[];
    /** Labels for the echoed ids. Absent ids fall back to the raw id on the client. */
    selectedLabels: Record<string, string>;
    default?: string | string[];
};
interface TableColumnBase {
    key: string;
    label: string;
    sortable: boolean;
    /**
     * Present when the column called `.toggleable()`. The server still sends
     * the column. The client decides whether to draw it.
     */
    toggleable?: {
        hiddenByDefault: boolean;
    };
}
/**
 * Discriminated on `kind`. `text`, `badge`, `datetime`, and `boolean` are
 * valid without `format` (badge may carry a color map, boolean may carry
 * labels and colors). `number`, `money`, `icon`, and `image` always carry
 * `format`. Image `size` defaults to 40 and `rounded` to false when the
 * resource omits them. `custom` carries `component` and `props` once per
 * column. Row cells hold only the value.
 */
export type TableColumn = (TableColumnBase & {
    kind: 'text';
}) | (TableColumnBase & {
    kind: 'datetime';
}) | (TableColumnBase & {
    kind: 'boolean';
    format?: BooleanColumnFormat;
}) | (TableColumnBase & {
    kind: 'custom';
    component: string;
    props: JsonObject;
}) | (TableColumnBase & {
    kind: 'badge';
    format?: BadgeColumnFormat;
}) | (TableColumnBase & {
    kind: 'number';
    format: NumberColumnFormat;
}) | (TableColumnBase & {
    kind: 'money';
    format: MoneyColumnFormat;
}) | (TableColumnBase & {
    kind: 'icon';
    format: IconColumnFormat;
}) | (TableColumnBase & {
    kind: 'image';
    format: ImageColumnFormat;
});
export interface RowAbilities {
    view: boolean;
    update: boolean;
    delete: boolean;
}
/** One summary under a column. `value` is null for an empty sum or average. */
export interface ColumnSummary {
    kind: AggregateFn;
    label: string;
    value: number | null;
}
export interface TableRow {
    /** The record identifier (resource.idKey), regardless of transformer output */
    id: string | number;
    /**
     * Present on each row while a group is active, including when that
     * column is hidden. `value` is a string or null, normalized on the
     * server. The client inserts a title row when `value` changes (`===`).
     * A null value's title is "None". Groups continue across pages: the
     * next page's first row still carries the group it belongs to.
     */
    __group?: {
        value: string | null;
        title: string;
    };
    /** Serialized cell values keyed by column key. Abilities never live in here. */
    values: Record<string, unknown>;
    /** Per-record UI truth. A read-only table forces every flag false. */
    abilities: RowAbilities;
    /** Names of row actions allowed for THIS record. Empty when read-only. */
    actions: string[];
    /**
     * Record actions denied with a policy message that opted into
     * `.authorizationTooltip()`. The name is not in `actions`. Omitted when
     * empty. Header and bulk actions never appear here.
     */
    disabledActions?: Record<string, string>;
}
export interface TableSchema {
    resource: string;
    columns: TableColumn[];
    rows: TableRow[];
    /**
     * Present when the resource declared summarizers and the source implements
     * `aggregate`. Keyed by column. Omitted for ApiSource. Values cover the
     * filtered query, not the current page and not a group.
     */
    summaries?: Record<string, ColumnSummary[]>;
    pagination: {
        page: number;
        perPage: number;
        total: number;
        lastPage: number;
    };
    /**
     * Declared groups. Omitted when the resource declares none, and omitted
     * on relation managers and embedded tables. Grouping is index-only.
     */
    groups?: Array<{
        key: string;
        label: string;
    }>;
    /**
     * Applied group, echoed back. `null` when the resource has groups and
     * none is active (an unknown key was ignored). Omitted together with
     * `groups`. `dir` is `asc` unless the URL said `groupDir=desc`.
     */
    group?: {
        key: string;
        dir: 'asc' | 'desc';
    } | null;
    /** Applied sort, echoed back — null when none (or when rejected) */
    sort: {
        key: string;
        dir: 'asc' | 'desc';
    } | null;
    search: string | null;
    /**
     * Applied filter values, echoed back (only keys defined as filters).
     * `''` means the user cleared that key, so a default stays off. It is not
     * applied to the source.
     */
    filters: Record<string, FilterValue>;
    /**
     * Chips for the applied filters. Plain data: the callbacks that built
     * the labels stay on the server.
     */
    filterIndicators: FilterIndicator[];
    meta: {
        idKey: string;
        urls: {
            index: string;
            create: string;
        };
        /**
         * Mount prefix the table was built with (`/admin`). Embedded tables
         * share it with the index. The client uses it in the column-visibility
         * storage key. It is not a query param.
         */
        prefix: string;
        /**
         * Table-level hints. `create` hides New. `update` / `delete` mean the
         * table is not read-only — a row may still deny them. Per-row truth
         * is `TableRow.abilities`.
         */
        abilities: Record<string, boolean>;
        /**
         * Row actions, built once per table. A form action carries
         * `form: 'lazy'` and `formUrl` instead of filled nodes.
         */
        actions: ActionSpec[];
        /** Actions operating on the row selection */
        bulkActions: ActionSpec[];
        /**
         * Actions with no row, rendered in the table toolbar. Omitted when
         * empty. Attach is the many-to-many header action.
         */
        headerActions?: ActionSpec[];
        filters: FilterSpec[];
        /**
         * Present only when `pagination.total === 0`. Omitted when rows exist,
         * including a page past the last row (empty `rows`, `total` above zero).
         */
        emptyState?: TableEmptyState;
        /**
         * Present when this table is embedded on an owner page. Visits go to
         * `url` with the table state nested under `query` (?rel[page]=…).
         */
        embed?: {
            url: string;
            query: string;
            relation: string;
        };
    };
}
