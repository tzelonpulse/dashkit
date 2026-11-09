import vine from '@vinejs/vine'
import type { ActionDef } from './actions.ts'
import { type FieldDef, field, humanize } from './fields.ts'

const PIVOT_FIELD_TYPES = new Set(['text', 'textarea', 'number'])

export interface BelongsToManyOptions {
  /** Registered resource that owns the related table. */
  resource: string
  /** Label column for the attach select. Also the generator's title column. */
  recordTitle: string
  /** Pivot attributes. The same fields render in the attach form and as table columns. */
  pivot?: FieldDef[]
}

/**
 * A relation manager shown on its owner's edit and view pages.
 * `name` keys the tab, `?relation=`, and `/relations/:name`. For HasMany
 * it equals `resource`. For BelongsToMany it is the Lucid relation name,
 * so two managers can point at the same resource.
 */
export class RelationDef {
  labelText?: string
  recordTitle?: string
  readonly pivot: FieldDef[] = []
  private actionFactory?: () => ActionDef[]
  /** Limits which related rows `options` and the submit check will accept. */
  attachQueryFn?: (query: any) => void

  constructor(
    readonly kind: 'hasMany' | 'belongsToMany',
    readonly name: string,
    readonly resource: string,
    readonly foreignKey: string
  ) {}

  /** Tab label. Defaults to the humanized child resource name. */
  // fallow-ignore-next-line unused-class-member -- public relation DSL, called from resources
  label(label: string): this {
    this.labelText = label
    return this
  }

  /** Attach, detach, and bulk detach. Only meaningful for belongsToMany. */
  // fallow-ignore-next-line unused-class-member -- public relation DSL, called from resources
  actions(factory: () => ActionDef[]): this {
    this.actionFactory = factory
    return this
  }

  /**
   * Extra constraint on the related model. Applied when listing unattached
   * options and again when the attach handler checks the submitted ids.
   */
  // fallow-ignore-next-line unused-class-member -- public relation DSL, called from resources
  attachQuery(fn: (query: any) => void): this {
    this.attachQueryFn = fn
    return this
  }

  get pivotKeys(): string[] {
    return this.pivot.map((item) => item.key)
  }

  /**
   * Fresh action defs. Attach receives the select plus the pivot fields,
   * and a Vine schema for `recordIds` and those fields. `recordLabel` is
   * the related resource's singular ("Tag").
   */
  resolvedActions(recordLabel?: string): ActionDef[] {
    const defs = this.actionFactory?.() ?? []
    if (this.kind !== 'belongsToMany') return defs
    const label = recordLabel ?? humanize(this.resource)
    for (const def of defs) {
      if (def.name !== 'attach') continue
      def.form([field.relation('recordIds').label(label).searchable(), ...this.pivot])
      def.validate(attachValidator(this.pivot))
    }
    return defs
  }
}

export const relation = {
  hasMany(resource: string, foreignKey: string): RelationDef {
    return new RelationDef('hasMany', resource, resource, foreignKey)
  },

  belongsToMany(name: string, options: BelongsToManyOptions): RelationDef {
    if (!options.recordTitle) {
      throw new Error(`relation.belongsToMany("${name}") requires recordTitle.`)
    }
    for (const item of options.pivot ?? []) assertPivotField(item)
    const def = new RelationDef('belongsToMany', name, options.resource, '')
    def.recordTitle = options.recordTitle
    def.pivot.push(...(options.pivot ?? []))
    return def
  },
}

function assertPivotField(item: FieldDef) {
  if (PIVOT_FIELD_TYPES.has(item.type)) return
  throw new Error(`Pivot field "${item.key}" must be text, textarea, or number.`)
}

function attachValidator(pivot: FieldDef[]) {
  const properties: Record<string, any> = {
    recordIds: vine.array(vine.string().trim().minLength(1)).minLength(1),
  }
  for (const item of pivot) {
    properties[item.key] = pivotRule(item)
  }
  return vine.object(properties)
}

function pivotRule(item: FieldDef) {
  if (item.type === 'number') return vine.number().optional()
  return vine.string().trim().optional()
}
