import { ProductSchema } from '#database/schema'

/**
 * Columns live on `ProductSchema` (`database/schema.ts`), which migrations
 * regenerate. `price` is text there so JSON matches the decimal strings
 * pg and mysql drivers return.
 */
export default class Product extends ProductSchema {
  declare category: 'electronics' | 'kitchen' | 'toys'
}
