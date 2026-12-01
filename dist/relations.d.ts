import type { ActionDef } from './actions.ts';
import { type FieldDef } from './fields.ts';
export interface BelongsToManyOptions {
    /** Registered resource that owns the related table. */
    resource: string;
    /** Label column for the attach select. Also the generator's title column. */
    recordTitle: string;
    /** Pivot attributes. The same fields render in the attach form and as table columns. */
    pivot?: FieldDef[];
}
/**
 * A relation manager shown on its owner's edit and view pages.
 * `name` keys the tab, `?relation=`, and `/relations/:name`. For HasMany
 * it equals `resource`. For BelongsToMany it is the Lucid relation name,
 * so two managers can point at the same resource.
 */
export declare class RelationDef {
    readonly kind: 'hasMany' | 'belongsToMany';
    readonly name: string;
    readonly resource: string;
    readonly foreignKey: string;
    labelText?: string;
    recordTitle?: string;
    readonly pivot: FieldDef[];
    private actionFactory?;
    /** Limits which related rows `options` and the submit check will accept. */
    attachQueryFn?: (query: any) => void;
    constructor(kind: 'hasMany' | 'belongsToMany', name: string, resource: string, foreignKey: string);
    /** Tab label. Defaults to the humanized child resource name. */
    label(label: string): this;
    /** Attach, detach, and bulk detach. Only meaningful for belongsToMany. */
    actions(factory: () => ActionDef[]): this;
    /**
     * Extra constraint on the related model. Applied when listing unattached
     * options and again when the attach handler checks the submitted ids.
     */
    attachQuery(fn: (query: any) => void): this;
    get pivotKeys(): string[];
    /**
     * Fresh action defs. Attach receives the select plus the pivot fields,
     * and a Vine schema for `recordIds` and those fields. `recordLabel` is
     * the related resource's singular ("Tag").
     */
    resolvedActions(recordLabel?: string): ActionDef[];
}
export declare const relation: {
    hasMany(resource: string, foreignKey: string): RelationDef;
    belongsToMany(name: string, options: BelongsToManyOptions): RelationDef;
};
