import { belongsTo, column, manyToMany } from '@adonisjs/lucid/orm'
import type { BelongsTo, ManyToMany } from '@adonisjs/lucid/types/relations'
import { PostSchema } from '#database/schema'
import Tag from '#models/tag'
import User from '#models/user'

/**
 * Columns live on `PostSchema` (`database/schema.ts`), which migrations
 * regenerate. `price` is text there so the money cell sees the same decimal
 * strings pg and mysql return. The hooks below are the bits the generated
 * schema does not know: sqlite booleans are 0/1, and tags and blocks are JSON.
 */
export default class Post extends PostSchema {
  declare status: 'draft' | 'published'

  declare visibility: 'public' | 'members' | 'private'

  @column({ consume: (value: unknown) => Boolean(value) })
  declare featured: boolean

  @column({ consume: (value: unknown) => Boolean(value) })
  declare allowComments: boolean

  @column({
    prepare: (value: unknown) => (value === null ? null : JSON.stringify(value)),
    consume: (value: string | null) => (value ? JSON.parse(value) : []),
  })
  declare tags: string[]

  @column({
    prepare: (value: unknown) => (value === null ? null : JSON.stringify(value)),
    consume: (value: string | null) => (value ? JSON.parse(value) : []),
  })
  declare blocks: Array<{ type: string; heading: string; body: string | null }>

  @belongsTo(() => User, { foreignKey: 'authorId' })
  declare author: BelongsTo<typeof User>

  /**
   * `tags` is the JSON checkbox column. This relation is the posts ↔ tags
   * pivot, so it cannot reuse that name.
   */
  @manyToMany(() => Tag, {
    pivotTable: 'post_tags',
    pivotForeignKey: 'post_id',
    pivotRelatedForeignKey: 'tag_id',
    pivotColumns: ['order'],
  })
  declare relatedTags: ManyToMany<typeof Tag>
}
