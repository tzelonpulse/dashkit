import type { BooleanStateColors, BooleanStateLabels } from '../shared/column_format.ts';
import type { JsonObject } from '../shared/json.ts';
import type { FieldHints } from './hints.ts';
export interface ConfirmSpec {
    heading: string;
    body?: string;
    submit?: string;
}
export type ActionColor = 'default' | 'danger';
export interface ToastSpec {
    type: 'success' | 'info' | 'error';
    message: string;
}
export type Operation = 'create' | 'edit' | 'view';
export interface OptionSpec {
    value: string | number | boolean | null;
    label: string;
}
interface FieldNodeBase {
    key: string;
    label: string;
    value: unknown;
    /** Server-computed each render. The client never infers it. */
    visible: boolean;
    /** Change triggers an Inertia partial reload (schema recompute). */
    reactive: boolean;
    span?: number;
    /** Derived from VineJS — advisory UX hints, never authority. */
    validation?: FieldHints;
}
export interface TextNode extends FieldNodeBase {
    type: 'text';
}
export interface NumberNode extends FieldNodeBase {
    type: 'number';
}
export interface DateNode extends FieldNodeBase {
    type: 'date';
    /** Full ISO datetime instead of `YYYY-MM-DD`. */
    time?: boolean;
}
export interface TextareaNode extends FieldNodeBase {
    type: 'textarea';
}
export interface SelectNode extends FieldNodeBase {
    type: 'select';
    options: OptionSpec[];
}
export interface DatetimeNode extends FieldNodeBase {
    type: 'datetime';
}
export interface RelationSelectNode extends FieldNodeBase {
    type: 'relation-select';
    /** Server pre-resolved label so first paint shows a name, not an id */
    valueLabel: string | null;
    multiple: boolean;
    searchable: boolean;
    source: {
        endpoint: string;
        minChars: number;
        debounceMs: number;
    };
}
export interface RepeaterNode extends FieldNodeBase {
    type: 'repeater';
    min: number;
    max?: number;
    reorderable: boolean;
    itemLabel?: {
        field: string;
        fallback: string;
    };
    /** The per-row schema — relative keys, no values (values live in `value`) */
    template: SchemaNode[];
    /** Clean indexed array of row objects — never carries synthetic row ids */
    value: Array<Record<string, unknown>>;
}
export interface FileNode extends FieldNodeBase {
    type: 'file';
    /** value is ALWAYS a string (temp token or permanent key) or null — §11.2 */
    valuePreviewUrl: string | null;
    accept?: string[];
    maxSizeKb?: number;
    upload: {
        endpoint: string;
    };
}
export interface CheckboxNode extends FieldNodeBase, BooleanStateLabels {
    type: 'checkbox';
    /** Yes / No / Unknown. Absent means the two-state checkbox. */
    nullable?: boolean;
    colors?: BooleanStateColors;
}
export interface ToggleNode extends FieldNodeBase, BooleanStateLabels {
    type: 'toggle';
    nullable?: boolean;
    colors?: BooleanStateColors;
}
export interface RadioNode extends FieldNodeBase {
    type: 'radio';
    options: OptionSpec[];
}
export interface CheckboxListNode extends FieldNodeBase {
    type: 'checkbox-list';
    options: OptionSpec[];
}
export interface HiddenNode extends FieldNodeBase {
    type: 'hidden';
}
/**
 * A registered component. `props` is the only place custom configuration
 * lives, so it cannot overwrite `key`, `value`, `visible`, or `validation`.
 */
export interface CustomFieldNode extends FieldNodeBase {
    type: 'custom';
    component: string;
    props: JsonObject;
}
export type FieldNode = TextNode | NumberNode | TextareaNode | SelectNode | DateNode | DatetimeNode | RelationSelectNode | RepeaterNode | FileNode | CheckboxNode | ToggleNode | RadioNode | CheckboxListNode | HiddenNode | CustomFieldNode;
/** Responsive column counts. A missing breakpoint cascades from the one below it. */
export interface ColumnCounts {
    default?: number;
    sm?: number;
    md?: number;
    lg?: number;
    xl?: number;
}
export interface SectionNode {
    type: 'section';
    key: string;
    label: string;
    columns?: number | ColumnCounts;
    children: SchemaNode[];
}
export interface TabsNode {
    type: 'tabs';
    key: string;
    children: TabNode[];
}
export interface TabNode {
    type: 'tab';
    key: string;
    label: string;
    icon?: string;
    badge?: string | number;
    children: SchemaNode[];
}
export interface GridNode {
    type: 'grid';
    key: string;
    columns: ColumnCounts;
    children: SchemaNode[];
}
export interface FieldsetNode {
    type: 'fieldset';
    key: string;
    label: string;
    columns?: number | ColumnCounts;
    children: SchemaNode[];
}
export type LayoutNode = SectionNode | TabsNode | TabNode | GridNode | FieldsetNode;
export type SchemaNode = FieldNode | LayoutNode;
/** Client-facing description of one action — behavior stays on the server */
export interface ActionSpec {
    name: string;
    label: string;
    color: ActionColor;
    /**
     * POST target. Body is `{ recordId? , recordIds?, context?, ...formFields }`.
     * `context` is `record` or `table` and only chooses redirect versus refresh.
     */
    url: string;
    confirm?: ConfirmSpec;
    /**
     * Modal form. Eager `SchemaNode[]` on a record page, where `fill()` has
     * already run. `'lazy'` on a table row: the nodes are not in the table
     * payload. Fetch `formUrl` with `?recordId=` when the modal opens.
     */
    form?: SchemaNode[] | 'lazy';
    /** Set only when `form` is `'lazy'`. The client never builds this URL. */
    formUrl?: string;
    /** Bulk actions POST { recordIds } instead of { recordId } */
    bulk?: boolean;
}
export interface FormSchema {
    resource: string;
    operation: Operation;
    record: {
        id: string | number;
    } | null;
    layout: SchemaNode[];
    meta: {
        submit: {
            method: 'post' | 'put';
            url: string;
        };
        /** Field keys whose change triggers router.reload */
        reloadOn: string[];
        abilities: Record<string, boolean>;
        /**
         * Actions this page shows. A name listed in `disabledActions` is rendered
         * disabled; every other spec here is allowed. Hidden actions are absent.
         */
        actions: ActionSpec[];
        /**
         * Record actions denied with a policy message that opted into
         * `.authorizationTooltip()`. Omitted when empty. The same names are in
         * `actions` so the button can render; the value is the tooltip text.
         */
        disabledActions?: Record<string, string>;
        /** Where a nested create/edit form returns to (a relation manager). */
        back?: {
            url: string;
            label: string;
        };
    };
}
/** Props dashkit passes to an app page component. Loader keys are spread beside this. */
export interface PageSchema {
    slug: string;
    url: string;
    title: string;
    heading: string;
    subheading?: string;
}
export {};
