import type { HttpContext } from '@adonisjs/core/http';
import type { ActionDef } from '../actions.ts';
import type { AccessFn, CanFn } from '../authorization.ts';
import type { DataSource } from '../data_source/types.ts';
import type { ResourceDefinition } from '../define_resource.ts';
import type { ActionSpec, FormSchema, Operation, SchemaNode } from './types.ts';
export interface BuildFormOptions<T> {
    operation: Operation;
    /** The source row (Lucid model, API object, …) for edit/view */
    record?: T | null;
    /** Current client form state, present on reactive round-trips */
    input?: Record<string, unknown> | null;
    /** URL prefix the dashkit routes are mounted under, e.g. "/admin" */
    prefix: string;
    /** Ability check for meta.abilities + action filtering. Absent = allow all. */
    can?: CanFn;
    /**
     * Same check as `can`, with the denial message. Handlers pass `accessFor`
     * so a tooltip can show the policy reason. Absent = derive a message-free
     * result from `can` (unit tests that only pass a boolean check).
     */
    access?: AccessFn;
    /** Passed into `.visible()` / `.hidden()`. Handlers always set this. */
    http?: HttpContext;
    /** Field keys left out of the layout (a relation manager hides the owner key) */
    omitKeys?: string[];
    /** Overrides the save target — nested relation create/update URLs */
    submit?: {
        method: 'post' | 'put';
        url: string;
    };
    /** Link back to the owner page */
    back?: {
        url: string;
        label: string;
    };
}
export declare function buildForm<T>(resource: ResourceDefinition<T>, options: BuildFormOptions<T>): Promise<FormSchema>;
interface ActionSpecBinding<T> {
    record?: T;
    source?: DataSource<T>;
    /** Present so prebuilt confirm copy can use the resource labels. */
    resource?: {
        name: string;
        nav?: {
            label?: string;
        };
    };
}
export declare function buildActionSpec<T>(def: ActionDef<T>, base: string, prefix: string, binding?: ActionSpecBinding<T>): Promise<ActionSpec>;
/**
 * Modal nodes for one record. The record page and
 * `GET …/actions/:name/form` both call this, so fill(), hints, and
 * relation first-paint labels cannot drift apart.
 */
export declare function buildActionForm<T>(def: ActionDef<T>, record: T, source: DataSource<T>, base: string, prefix: string): Promise<SchemaNode[]>;
export {};
