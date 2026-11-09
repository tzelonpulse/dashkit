import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Grouping orders by `status`, and a null status is the "None" group.
 * The index is the one the grouping docs recommend on the group column.
 */
export default class extends BaseSchema {
  protected tableName = 'posts'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('status').nullable().defaultTo('draft').alter()
    })
    this.schema.alterTable(this.tableName, (table) => {
      table.index(['status'], 'posts_status_index')
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropIndex(['status'], 'posts_status_index')
    })
    this.schema.alterTable(this.tableName, (table) => {
      table.string('status').notNullable().defaultTo('draft').alter()
    })
  }
}
