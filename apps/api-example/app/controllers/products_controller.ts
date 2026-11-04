import vine from '@vinejs/vine'
import type { HttpContext } from '@adonisjs/core/http'
import { appTimeZone, dateRangeBounds } from '#date_range'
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
    applyProductFilters(query, request.qs())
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

type ProductListQuery = ReturnType<typeof Product.query>

function applyProductFilters(query: ProductListQuery, qs: Record<string, unknown>) {
  applyCategories(query, qs.category)
  applyFeatured(query, qs.featured)
  if (qs.inStock === 'true') query.where('stock', '>', 0)
  applyPrice(query, qs.price)
  applyCreatedAt(query, qs.createdAt)
  applyBrand(query, qs.brandId)
}

function stringList(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String).filter((value) => value !== '')
  if (typeof raw === 'string' && raw !== '') return [raw]
  return []
}

function applyCategories(query: ProductListQuery, raw: unknown) {
  const categories = stringList(raw)
  const only = categories[0]
  if (categories.length === 1 && only !== undefined) query.where('category', only)
  else if (categories.length > 1) query.whereIn('category', categories)
}

function applyFeatured(query: ProductListQuery, raw: unknown) {
  const featured = String(raw ?? '')
  if (featured === 'true') query.where('featured', true)
  else if (featured === 'false') query.where('featured', false)
}

export function applyPrice(query: ProductListQuery, raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return
  const record = raw as { min?: unknown; max?: unknown }
  const min = finitePrice(record.min)
  const max = finitePrice(record.max)
  if (min !== undefined) query.where('price', '>=', min)
  if (max !== undefined) query.where('price', '<=', max)
}

function finitePrice(value: unknown): number | undefined {
  if (typeof value !== 'string' || value === '') return undefined
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : undefined
}

function applyCreatedAt(query: ProductListQuery, raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return
  const record = raw as { from?: unknown; until?: unknown }
  const bounds = dateRangeBounds(
    {
      from: typeof record.from === 'string' ? record.from : null,
      until: typeof record.until === 'string' ? record.until : null,
    },
    { time: false, zone: appTimeZone() }
  )
  if (bounds.from) query.where('created_at', bounds.from.operator, bounds.from.value)
  if (bounds.until) query.where('created_at', bounds.until.operator, bounds.until.value)
}

function applyBrand(query: ProductListQuery, raw: unknown) {
  const values = stringList(raw)
  if (values.length === 0) return
  const wantsNull = values.includes('_none')
  const ids = values.filter((value) => value !== '_none').map(Number)
  query.where((builder) => {
    if (wantsNull) builder.whereNull('brandId')
    if (ids.length === 0) return
    if (wantsNull) builder.orWhereIn('brandId', ids)
    else builder.whereIn('brandId', ids)
  })
}
