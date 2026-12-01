import type { HttpContext } from '@adonisjs/core/http';
import type { ActionDef } from '../actions.ts';
import type { AccessFn, CanFn } from '../authorization.ts';
import type { ColumnDef } from '../columns.ts';
import type { DataSource } from '../data_source/types.ts';
import type { ResourceDefinition } from '../define_resource.ts';
import type { TableSchema } from './table_types.ts';
export interface BuildTableOptions<T = any> {
    page: number;
    perPage: number;
    sort?: {
        key: string;
        dir: 'asc' | 'desc';
    } | null;
    search?: string | null;
    /** Raw filter input, keyed by filter key. Absent keys use defaults. */
    filters?: Record<string, unknown> | null;
    /** URL prefix the dashkit routes are mounted under, e.g. "/admin" */
    prefix: string;
    /** Ability check for meta.abilities and per-row checks. Absent = allow all. */
    can?: CanFn;
    /**
     * Same check as `can`, with the denial message. Handlers pass `accessFor`.
     * Absent = derive a message-free result from `can`.
     */
    access?: AccessFn;
    /** Passed into `.visible()` / `.hidden()`. Handlers always set this. */
    http?: HttpContext;
    /** Overrides resource.source — a ScopedSource for relation managers */
    source?: DataSource<any>;
    /** Row link base. Defaults to `${prefix}/${resource}`. Action URLs stay on the resource. */
    urls?: {
        index: string;
        create: string;
    };
    /** Columns and filters dropped from the schema (the owner foreign key) */
    omitKeys?: string[];
    /** View pages: no create, no edit link, no row or bulk actions */
    readOnly?: boolean;
    /** Embedded on an owner page — the client visits this URL with namespaced query */
    embed?: {
        url: string;
        query: string;
        relation: string;
    };
    /**
     * Requested `?group=` and `?groupDir=`. An unknown key or a direction
     * other than `desc` is ignored (the direction falls back to `asc`).
     * Relation tables leave this unset and pass `allowGroups: false`.
     */
    group?: {
        key: string;
        dir: string;
    } | null;
    /**
     * Index tables group. Relation managers and embedded tables pass false
     * so `groups` stays off the schema and `list` is not called with `group`.
     */
    allowGroups?: boolean;
    /** POST target for actions. Defaults to the resource. Relation actions use the owner route. */
    actionBase?: string;
    /** Replaces `resource.actions()`. A many-to-many manager passes its own actions. */
    actionDefs?: ActionDef<T>[];
    /** Columns appended after the resource table (pivot attributes). */
    extraColumns?: ColumnDef[];
    /** Values merged onto each serialized row (pivot attributes from `$extras`). */
    extraValues?: (row: T) => Record<string, unknown>;
    /** When false, the New button stays off. Many-to-many has no nested create. */
    allowCreate?: boolean;
}
export declare function buildTable<T>(resource: ResourceDefinition<T>, options: BuildTableOptions<T>): Promise<TableSchema>;
