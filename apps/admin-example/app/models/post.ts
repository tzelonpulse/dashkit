import { belongsTo, column, manyToMany } from '@adonisjs/lucid/orm'
import type { BelongsTo, ManyToMany } from '@adonisjs/lucid/types/relations'
import { PostSchema } from '#database/schema'
import Tag from '#models/tag'
import User from '#models/user'

/**
 * Columns live on `PostSchema` (`database/schema.ts`), which migrations
 * regenerate. The hooks below cover what that file does not: sqlite stores
 * booleans as 0/1 and decimals as numbers, while Postgres returns real
 * booleans, numeric strings, and already-parsed JSON.
 */
function readJson<T>(value: unknown, empty: T): T {
  if (value === null || value === undefined || value === '') return empty
  if (typeof value === 'string') return JSON.parse(value) as T
  return value as T
}

function moneyText(value: unknown): string | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'string' && /^-?\d+\.\d{2}$/.test(value)) return value
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return String(value)
  return numeric.toFixed(2)
}

export default class Post extends PostSchema {
  declare status: 'draft' | 'published' | null

  declare visibility: 'public' | 'members' | 'private'

  @column({ consume: (value: unknown) => moneyText(value) })
  declare price: string | null

  @column({ consume: (value: unknown) => Boolean(value) })
  declare featured: boolean

  @column({ consume: (value: unknown) => Boolean(value) })
  declare allowComments: boolean

  @column({
    prepare: (value: unknown) => (value === null ? null : JSON.stringify(value)),
    consume: (value: unknown) => readJson(value, [] as string[]),
  })
  declare tags: string[]

  @column({
    prepare: (value: unknown) => (value === null ? null : JSON.stringify(value)),
    consume: (value: unknown) =>
      readJson(value, [] as Array<{ type: string; heading: string; body: string | null }>),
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
