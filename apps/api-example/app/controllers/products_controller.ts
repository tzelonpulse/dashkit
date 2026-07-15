import vine from '@vinejs/vine'
import type { HttpContext } from '@adonisjs/core/http'
import Product from '#models/product'

const SORTABLE = new Set(['name', 'category', 'created_at', 'createdAt'])

const productPayload = vine.compile(
  vine.object({
    name: vine.string().trim().minLength(1).maxLength(255),
    description: vine.string().nullable().optional(),
    category: vine.enum(['electronics', 'kitchen', 'toys']),
  })
)

/**
 * The upstream side of dashkit's ApiSource REST conventions:
 * GET /products?skip&limit&q&sort&dir → { items, total }
 */
export default class ProductsController {
  async index({ request, response }: HttpContext) {
    const skip = Math.max(0, Number(request.input('skip', 0)) || 0)
    const limit = Math.min(100, Number(request.input('limit', 10)) || 10)
    const q = String(request.input('q', ''))
    const sort = String(request.input('sort', ''))
    const dir = request.input('dir') === 'desc' ? 'desc' : 'asc'

    const query = Product.query()
    if (q) query.whereILike('name', `%${q}%`)
    const category = String(request.input('category', ''))
    if (category) query.where('category', category)
    if (sort && SORTABLE.has(sort)) query.orderBy(sort, dir)

    const [items, total] = await Promise.all([
      query.clone().offset(skip).limit(limit),
      query.clone().count('* as total'),
    ])

    return response.json({ items, total: Number(total[0].$extras.total) })
  }

  async show({ params, response }: HttpContext) {
    const product = await Product.find(params.id)
    if (!product) return response.notFound({ message: 'Product not found' })
    return response.json(product)
  }

  async store({ request, response }: HttpContext) {
    const payload = await request.validateUsing(productPayload)
    const product = await Product.create(payload)
    return response.created(product)
  }

  async update({ params, request, response }: HttpContext) {
    const product = await Product.find(params.id)
    if (!product) return response.notFound({ message: 'Product not found' })
    const payload = await request.validateUsing(productPayload)
    product.merge(payload)
    await product.save()
    return response.json(product)
  }

  async destroy({ params, response }: HttpContext) {
    const product = await Product.find(params.id)
    if (!product) return response.notFound({ message: 'Product not found' })
    await product.delete()
    return response.json({ deleted: true })
  }
}
