import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'posts'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      // numeric so Postgres sum/avg are numeric aggregates (the driver
      // returns those as strings). The Post model normalizes the cell
      // value to a 2-decimal string on every engine.
      table.decimal('price', 12, 2).nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('price')
    })
  }
}
