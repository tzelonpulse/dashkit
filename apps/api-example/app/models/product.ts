import { column } from '@adonisjs/lucid/orm'
import { ProductSchema } from '#database/schema'

/**
 * Columns live on `ProductSchema` (`database/schema.ts`), which migrations
 * regenerate. `price` is text there so JSON matches the decimal strings
 * pg and mysql drivers return. SQLite stores `featured` as 0/1.
 */
export default class Product extends ProductSchema {
  declare category: 'electronics' | 'kitchen' | 'toys'

  @column({ consume: (value: unknown) => Boolean(value) })
  declare featured: boolean
}
