import type { HttpContext } from '@adonisjs/core/http';
import { type ActionContext, type ActionDef, type RelationActionTarget } from '../actions.ts';
import type { DataSource } from '../data_source/types.ts';
export interface PreparedAction {
    record: unknown;
    records?: unknown[];
    skipped: number;
}
export interface ActionRunBindings {
    source: DataSource<any>;
    resource: ActionContext['resource'];
    owner?: unknown;
    relation?: RelationActionTarget;
    /** Where a record-page delete goes. A table post still redirects back. */
    indexUrl: string;
}
/**
 * Vine, hooks, the handler, then a flash and a redirect. Authorization has
 * already run. A Vine failure is not caught: the session middleware flashes
 * the error bag and redirects back. `cancel()` flashes an error and
 * redirects back. Any other throw stays a 500.
 */
export declare function runPreparedAction(ctx: HttpContext, definition: ActionDef<any>, prepared: PreparedAction, bindings: ActionRunBindings): Promise<void>;
