import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'posts'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.boolean('featured').notNullable().defaultTo(false)
      table.boolean('allow_comments').notNullable().defaultTo(true)
      table.string('visibility').notNullable().defaultTo('public')
      table.json('tags').nullable()
      table.string('internal_ref').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('featured')
      table.dropColumn('allow_comments')
      table.dropColumn('visibility')
      table.dropColumn('tags')
      table.dropColumn('internal_ref')
    })
  }
}
