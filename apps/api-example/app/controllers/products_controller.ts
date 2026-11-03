import vine from '@vinejs/vine'
import type { HttpContext } from '@adonisjs/core/http'
import Product from '#models/product'

const SORTABLE = new Set(['name', 'category', 'created_at', 'createdAt'])

const BRANDS = [
  { value: 1, label: 'Acme' },
  { value: 2, label: 'Globex' },
]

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

    const rawCategory = request.qs().category
    const categories = Array.isArray(rawCategory)
      ? rawCategory.map(String).filter((value) => value !== '')
      : typeof rawCategory === 'string' && rawCategory !== ''
        ? [rawCategory]
        : []
    if (categories.length === 1) query.where('category', categories[0])
    else if (categories.length > 1) query.whereIn('category', categories)

    const featured = String(request.input('featured', ''))
    if (featured === 'true') query.where('featured', true)
    else if (featured === 'false') query.where('featured', false)

    const rawBrand = request.qs().brandId
    const brandValues = Array.isArray(rawBrand)
      ? rawBrand.map(String).filter((value) => value !== '')
      : typeof rawBrand === 'string' && rawBrand !== ''
        ? [rawBrand]
        : []
    if (brandValues.length > 0) {
      const wantsNull = brandValues.includes('_none')
      const ids = brandValues.filter((value) => value !== '_none').map(Number)
      query.where((builder) => {
        if (wantsNull) builder.whereNull('brandId')
        if (ids.length > 0) {
          if (wantsNull) builder.orWhereIn('brandId', ids)
          else builder.whereIn('brandId', ids)
        }
      })
    }

    if (sort && SORTABLE.has(sort)) query.orderBy(sort, dir)

    const [items, total] = await Promise.all([
      query.clone().offset(skip).limit(limit),
      query.clone().count('* as total'),
    ])

    return response.json({ items, total: Number(total[0].$extras.total) })
  }

  async relation({ params, request, response }: HttpContext) {
    if (params.field !== 'brandId') return response.notFound({ message: 'Unknown relation' })
    const q = String(request.input('q', '')).toLowerCase()
    const limit = Math.min(20, Number(request.input('limit', 20)) || 20)
    const items = (q ? BRANDS.filter((brand) => brand.label.toLowerCase().includes(q)) : BRANDS).slice(
      0,
      limit
    )
    return response.json({ items })
  }

  async labels({ params, request, response }: HttpContext) {
    if (params.field !== 'brandId') return response.notFound({ message: 'Unknown relation' })
    const raw = request.qs().id
    const ids = new Set(
      Array.isArray(raw) ? raw.map(String) : typeof raw === 'string' && raw !== '' ? [raw] : []
    )
    return response.json({ items: BRANDS.filter((brand) => ids.has(String(brand.value))) })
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
