import type { ActionDef } from './actions.ts';
import type { AuthorizeHook } from './authorization.ts';
import { type ColumnDef, type IconName } from './columns.ts';
import { type GroupDef } from './groups.ts';
import type { DataSource, FilterValue, QueryOf } from './data_source/types.ts';
import { type BaseFilter, type FilterBuilder } from './filters.ts';
import type { FormDef } from './fields.ts';
import type { RelationDef } from './relations.ts';
import type { IntrospectableValidator } from './schema/hints.ts';
import { type SerializeFn, type TransformerInput } from './transformer.ts';
/** Copy for the unfiltered empty table. Filtered tables keep the generic heading. */
export interface EmptyStateConfig {
    heading?: string;
    description?: string;
    icon?: IconName;
}
export interface NavConfig {
    /** Menu label; defaults to the humanized resource name, or the page title */
    label?: string;
    /** Collapasible-group heading the item sits under */
    group?: string;
    /** Menu position; defaults to registration order */
    sort?: number;
    /** Server-computed badge (e.g. a pending count), resolved per render */
    badge?: () => Promise<string | number | null> | string | number | null;
    hidden?: boolean;
    /**
     * Reserved for nav icons (#20). Accepted on the config and not rendered yet.
     */
    icon?: IconName;
}
export interface ResourceConfig<T, S extends DataSource<T> = DataSource<T>> {
    /** URL slug and registry key, e.g. "posts" */
    name: string;
    /** Lucid or API backed — the resource never knows the difference */
    source: S;
    /**
     * `NoInfer` so the row type is taken from `source`, not from this callback.
     * An inline `(row) =>` is then exactly the source row. Do not pass a row
     * type argument to `defineResource`.
     */
    transformer: TransformerInput<NoInfer<T>>;
    /** VineJS compiled validator — the single source of truth for validation */
    validator: IntrospectableValidator;
    form: () => FormDef[];
    table?: () => ColumnDef[];
    /**
     * Index-table groups. Relation managers and embedded tables leave them
     * out. `group('status').label('Status').titleFrom(row => string)`.
     */
    groups?: () => GroupDef[];
    /**
     * Unfiltered empty-table copy. Relation tables use the child resource's
     * config. Heading and description must be non-empty when set. `icon` is
     * checked with the same Lucide list as `column().icon()`.
     */
    emptyState?: EmptyStateConfig;
    /**
     * `filter` is a builder whose `.query()` callback is `QueryOf<S>`.
     * Name the parameter `filter` so it shadows the `unknown` export.
     * `.optionsQuery()` is the related model's query and is not this `Q`.
     * A `.query()` type argument that is not `QueryOf<S>` is a type error.
     * Do not pass a row type argument. The row comes from `source`.
     */
    filters?: (filter: FilterBuilder<NoInfer<QueryOf<S>>>) => Array<BaseFilter<FilterValue, QueryOf<S>, any>>;
    actions?: () => ActionDef<NoInfer<T>>[];
    /** Child resources managed from this resource's edit and view pages */
    relations?: () => RelationDef[];
    nav?: NavConfig;
    /** Authorization seam — e.g. `bouncerPolicy(PostPolicy)`. Absent = allow all. */
    authorize?: AuthorizeHook;
    /** Which record property is the identifier. Defaults to "id". */
    idKey?: string;
}
export interface ResourceDefinition<T = Record<string, unknown>> {
    kind: 'resource';
    name: string;
    source: DataSource<T>;
    serialize: SerializeFn<T>;
    validator: IntrospectableValidator;
    form: () => FormDef[];
    table?: () => ColumnDef[];
    groups?: () => GroupDef[];
    emptyState?: EmptyStateConfig;
    filters?: () => Array<BaseFilter<any, any, any>>;
    actions?: () => ActionDef<T>[];
    /** Child resources managed from this resource's edit and view pages */
    relations?: () => RelationDef[];
    nav?: NavConfig;
    authorize?: AuthorizeHook;
    idKey: string;
    /** Set by `DashkitRegistry.register`. Sort fallback for the merged nav. */
    registrationIndex: number;
}
/** Row type of a source, read from `list()`. Not `any`. */
type RowOf<S> = S extends {
    list(...args: never): Promise<{
        rows: (infer R)[];
    }>;
} ? R : never;
export declare function defineResource<S extends DataSource<any, any>>(config: ResourceConfig<RowOf<S>, S>): ResourceDefinition<RowOf<S>>;
export declare function defineResource<T>(config: ResourceConfig<T, DataSource<T>>): ResourceDefinition<T>;
export {};
