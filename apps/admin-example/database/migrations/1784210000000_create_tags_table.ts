import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.createTable('tags', (table) => {
      table.increments('id').notNullable()
      table.string('name', 100).notNullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
    })

    this.schema.createTable('post_tags', (table) => {
      table.integer('post_id').unsigned().notNullable().references('id').inTable('posts').onDelete('CASCADE')
      table.integer('tag_id').unsigned().notNullable().references('id').inTable('tags').onDelete('CASCADE')
      table.integer('order').notNullable().defaultTo(0)
      table.primary(['post_id', 'tag_id'])
    })
  }

  async down() {
    this.schema.dropTable('post_tags')
    this.schema.dropTable('tags')
  }
}
