import { type SchemaRules } from '@adonisjs/lucid/types/schema_generator'

/**
 * `price` is numeric. SQLite reports that as a number and Postgres as a
 * string. The Post model always consumes it as a 2-decimal string, so the
 * generated column stays `string` on both engines.
 */
export default {
  tables: {
    posts: {
      columns: {
        price: {
          tsType: 'string',
          decorators: [{ name: '@column' }],
        },
      },
    },
  },
} satisfies SchemaRules
