import vine from '@vinejs/vine';
import { field, humanize } from "./fields.js";
const PIVOT_FIELD_TYPES = new Set(['text', 'textarea', 'number']);
/**
 * A relation manager shown on its owner's edit and view pages.
 * `name` keys the tab, `?relation=`, and `/relations/:name`. For HasMany
 * it equals `resource`. For BelongsToMany it is the Lucid relation name,
 * so two managers can point at the same resource.
 */
export class RelationDef {
    kind;
    name;
    resource;
    foreignKey;
    labelText;
    recordTitle;
    pivot = [];
    actionFactory;
    /** Limits which related rows `options` and the submit check will accept. */
    attachQueryFn;
    constructor(kind, name, resource, foreignKey) {
        this.kind = kind;
        this.name = name;
        this.resource = resource;
        this.foreignKey = foreignKey;
    }
    /** Tab label. Defaults to the humanized child resource name. */
    // fallow-ignore-next-line unused-class-member -- public relation DSL, called from resources
    label(label) {
        this.labelText = label;
        return this;
    }
    /** Attach, detach, and bulk detach. Only meaningful for belongsToMany. */
    // fallow-ignore-next-line unused-class-member -- public relation DSL, called from resources
    actions(factory) {
        this.actionFactory = factory;
        return this;
    }
    /**
     * Extra constraint on the related model. Applied when listing unattached
     * options and again when the attach handler checks the submitted ids.
     */
    // fallow-ignore-next-line unused-class-member -- public relation DSL, called from resources
    attachQuery(fn) {
        this.attachQueryFn = fn;
        return this;
    }
    get pivotKeys() {
        return this.pivot.map((item) => item.key);
    }
    /**
     * Fresh action defs. Attach receives the select plus the pivot fields,
     * and a Vine schema for `recordIds` and those fields. `recordLabel` is
     * the related resource's singular ("Tag").
     */
    resolvedActions(recordLabel) {
        const defs = this.actionFactory?.() ?? [];
        if (this.kind !== 'belongsToMany')
            return defs;
        const label = recordLabel ?? humanize(this.resource);
        for (const def of defs) {
            if (def.name !== 'attach')
                continue;
            def.form([field.relation('recordIds').label(label).searchable(), ...this.pivot]);
            def.validate(attachValidator(this.pivot));
        }
        return defs;
    }
}
export const relation = {
    hasMany(resource, foreignKey) {
        return new RelationDef('hasMany', resource, resource, foreignKey);
    },
    belongsToMany(name, options) {
        if (!options.recordTitle) {
            throw new Error(`relation.belongsToMany("${name}") requires recordTitle.`);
        }
        for (const item of options.pivot ?? [])
            assertPivotField(item);
        const def = new RelationDef('belongsToMany', name, options.resource, '');
        def.recordTitle = options.recordTitle;
        def.pivot.push(...(options.pivot ?? []));
        return def;
    },
};
function assertPivotField(item) {
    if (PIVOT_FIELD_TYPES.has(item.type))
        return;
    throw new Error(`Pivot field "${item.key}" must be text, textarea, or number.`);
}
function attachValidator(pivot) {
    const properties = {
        recordIds: vine.array(vine.string().trim().minLength(1)).minLength(1),
    };
    for (const item of pivot) {
        properties[item.key] = pivotRule(item);
    }
    return vine.object(properties);
}
function pivotRule(item) {
    if (item.type === 'number')
        return vine.number().optional();
    return vine.string().trim().optional();
}
