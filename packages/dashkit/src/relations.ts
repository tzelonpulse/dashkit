/**
 * A relation manager is a child resource shown on its owner's edit and view
 * pages. HasMany only: the owner id is forced onto the child through a
 * scoped data source, and the child's form, table, actions, and authorize
 * hook are reused.
 */
export class RelationDef {
  labelText?: string

  constructor(
    readonly kind: 'hasMany',
    readonly resource: string,
    readonly foreignKey: string
  ) {}

  /** Tab label. Defaults to the humanized child resource name. */
  label(label: string): this {
    this.labelText = label
    return this
  }
}

export const relation = {
  hasMany(resource: string, foreignKey: string): RelationDef {
    return new RelationDef('hasMany', resource, foreignKey)
  },
}
