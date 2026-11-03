import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import User from '#models/user'

export default class Post extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare title: string

  @column()
  declare body: string | null

  @column()
  declare status: 'draft' | 'published'

  @column.dateTime()
  declare publishedAt: DateTime | null

  @column()
  declare authorId: number | null

  @column()
  declare coverImage: string | null

  // Text on purpose: pg/mysql decimals arrive as strings, and the money
  // cell coerces them. sqlite would hand a numeric column back as a number.
  @column()
  declare price: string | null

  // sqlite stores booleans as 0/1 — normalize on read
  @column({ consume: (value: unknown) => Boolean(value) })
  declare featured: boolean

  @column({ consume: (value: unknown) => Boolean(value) })
  declare allowComments: boolean

  @column()
  declare visibility: 'public' | 'members' | 'private'

  @column({
    prepare: (value: unknown) => (value === null ? null : JSON.stringify(value)),
    consume: (value: string | null) => (value ? JSON.parse(value) : []),
  })
  declare tags: string[]

  @column()
  declare internalRef: string | null

  @column({
    prepare: (value: unknown) => (value === null ? null : JSON.stringify(value)),
    consume: (value: string | null) => (value ? JSON.parse(value) : []),
  })
  declare blocks: Array<{ type: string; heading: string; body: string | null }>

  @belongsTo(() => User, { foreignKey: 'authorId' })
  declare author: BelongsTo<typeof User>

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime
}
