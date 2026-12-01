import { createServer, type Server } from 'node:http'
import type { DateTime } from 'luxon'
import { dateRangeBounds } from '@tzelonpulse/dashkit'

/**
 * Same catalog the api-example seeder ships. The products browser test
 * looks for "Keyboard" on the first page.
 */
const NAMES = [
  'Keyboard',
  'Kettle',
  'Kite',
  'Monitor',
  'Blender',
  'Puzzle',
  'Webcam',
  'Toaster',
  'Robot kit',
  'Headphones',
  'Grinder',
  'Board game',
  'Microphone',
  'Air fryer',
  'Yo-yo',
  'Speaker',
  'Whisk',
  'Model train',
  'Charger',
  'Skillet',
  'Building blocks',
  'Router',
  'Peeler',
  'Drone',
  'Mouse',
]

const CATEGORIES = ['electronics', 'kitchen', 'toys'] as const

interface ProductRow {
  id: number
  name: string
  description: string
  category: (typeof CATEGORIES)[number]
  /** Decimal as a string, the shape pg/mysql and this stub both send. */
  price: string
  stock: number
  featured: boolean
  /** 1 Acme, 2 Globex, or null. The relation filter forwards this as-is. */
  brandId: number | null
  createdAt: string
  updatedAt: string
}

/** More than RELATION_OPTIONS_LIMIT. The stub ignores `limit` on purpose. */
/** GET /products query strings, in arrival order. Grouping tests read the upstream sort. */
export const productListRequests: string[] = []

const BRANDS = [
  { value: 1, label: 'Acme' },
  { value: 2, label: 'Globex' },
  ...Array.from({ length: 23 }, (_, index) => ({
    value: index + 3,
    label: `Brand ${index + 3}`,
  })),
]

function seedRows(): ProductRow[] {
  return NAMES.map((name, index) => {
    // Keyboard is 23:30 Asia/Jerusalem on 15 Oct 2026. Kettle is 00:30 the next day.
    const createdAt =
      index === 0
        ? '2026-10-15T20:30:00.000Z'
        : index === 1
          ? '2026-10-15T21:30:00.000Z'
          : '2026-01-01T00:00:00.000Z'
    return {
      id: index + 1,
      name,
      description: `A very fine ${name.toLowerCase()}.`,
      category: CATEGORIES[index % CATEGORIES.length],
      price: index === 0 ? '1234.50' : (19.5 + index).toFixed(2),
      stock: index === 0 ? 1234 : index === NAMES.length - 1 ? 0 : index + 1,
      featured: index % 5 === 0,
      brandId: index < 5 ? 1 : index < 10 ? 2 : null,
      createdAt,
      updatedAt: createdAt,
    }
  })
}

function createdAtInBounds(
  createdAt: string,
  bounds: { from?: { operator: string; at: DateTime }; until?: { operator: string; at: DateTime } }
): boolean {
  const time = Date.parse(createdAt)
  if (bounds.from && time < bounds.from.at.toMillis()) return false
  if (bounds.until) {
    const end = bounds.until.at.toMillis()
    if (bounds.until.operator === '<' ? time >= end : time > end) return false
  }
  return true
}

/**
 * In-process stand-in for apps/api-example. Speaks the ApiSource REST
 * contract at `/products` so admin-example tests do not need a second app.
 */
export function startProductsStub({
  now = () => new Date(),
}: {
  now?: () => Date
} = {}): Promise<{ url: string } & AsyncDisposable> {
  const rows = seedRows()

  const server: Server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    const idMatch = url.pathname.match(/^\/products\/(\d+)$/)

    function json(status: number, body: unknown) {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }

    if (req.method === 'GET' && url.pathname === '/products') {
      productListRequests.push(`${url.pathname}${url.search}`)
      const q = url.searchParams.get('q')?.toLowerCase()
      const categories = url.searchParams.getAll('category[]')
      const category = categories.length > 0 ? null : url.searchParams.get('category')
      const featured = url.searchParams.get('featured')
      let filtered = rows
      if (q) filtered = filtered.filter((row) => row.name.toLowerCase().includes(q))
      if (categories.length > 0) {
        filtered = filtered.filter((row) => categories.includes(row.category))
      } else if (category) {
        filtered = filtered.filter((row) => row.category === category)
      }
      if (featured === 'true') filtered = filtered.filter((row) => row.featured)
      else if (featured === 'false') filtered = filtered.filter((row) => !row.featured)
      if (url.searchParams.get('inStock') === 'true') {
        filtered = filtered.filter((row) => row.stock > 0)
      }
      const minPrice = url.searchParams.get('price[min]')
      const maxPrice = url.searchParams.get('price[max]')
      if (minPrice) filtered = filtered.filter((row) => Number(row.price) >= Number(minPrice))
      if (maxPrice) filtered = filtered.filter((row) => Number(row.price) <= Number(maxPrice))
      const createdFrom = url.searchParams.get('createdAt[from]')
      const createdUntil = url.searchParams.get('createdAt[until]')
      if (createdFrom || createdUntil) {
        const zone = process.env.TZ && process.env.TZ.length > 0 ? process.env.TZ : 'UTC'
        const bounds = dateRangeBounds(
          { from: createdFrom, until: createdUntil },
          { time: false, zone }
        )
        filtered = filtered.filter((row) => createdAtInBounds(row.createdAt, bounds))
      }

      const brands = url.searchParams.getAll('brandId[]')
      const brand = brands.length > 0 ? null : url.searchParams.get('brandId')
      const brandValues = brands.length > 0 ? brands : brand ? [brand] : []
      if (brandValues.length > 0) {
        const wantsNull = brandValues.includes('_none')
        const ids = brandValues.filter((value) => value !== '_none')
        filtered = filtered.filter(
          (row) =>
            (wantsNull && row.brandId === null) ||
            (row.brandId !== null && ids.includes(String(row.brandId)))
        )
      }

      const sort = url.searchParams.get('sort')
      const dir = url.searchParams.get('dir') === 'desc' ? -1 : 1
      if (sort === 'name' || sort === 'category' || sort === 'createdAt' || sort === 'created_at') {
        const key = sort === 'created_at' ? 'createdAt' : sort
        filtered = [...filtered].sort((a, b) => {
          if (a[key] === b[key]) return 0
          return a[key] < b[key] ? -dir : dir
        })
      }

      const skip = Math.max(0, Number(url.searchParams.get('skip') ?? 0) || 0)
      const limit = Math.min(100, Number(url.searchParams.get('limit') ?? 10) || 10)
      return json(200, { items: filtered.slice(skip, skip + limit), total: filtered.length })
    }

    if (req.method === 'GET' && url.pathname === '/products/rel/brandId/labels') {
      const ids = new Set(url.searchParams.getAll('id'))
      const items = BRANDS.filter((brand) => ids.has(String(brand.value)))
      return json(200, { items })
    }

    if (req.method === 'GET' && url.pathname === '/products/rel/brandId') {
      const q = url.searchParams.get('q')?.toLowerCase() ?? ''
      // Ignore `limit`. ApiSource and the filter route cap the page at 20.
      const items = q ? BRANDS.filter((brand) => brand.label.toLowerCase().includes(q)) : BRANDS
      return json(200, { items })
    }

    if (req.method === 'GET' && idMatch) {
      const row = rows.find((candidate) => candidate.id === Number(idMatch[1]))
      return row ? json(200, row) : json(404, { message: 'Product not found' })
    }

    if (
      (req.method === 'PUT' || req.method === 'POST') &&
      (idMatch || url.pathname === '/products')
    ) {
      const chunks: Buffer[] = []
      req.on('data', (chunk) => chunks.push(chunk))
      req.on('end', () => {
        let payload: Partial<ProductRow> = {}
        try {
          payload = JSON.parse(Buffer.concat(chunks).toString() || '{}') as Partial<ProductRow>
        } catch {
          return json(400, { message: 'Invalid JSON' })
        }
        if (req.method === 'POST' && url.pathname === '/products') {
          const row: ProductRow = {
            id: rows.reduce((max, candidate) => Math.max(max, candidate.id), 0) + 1,
            name: String(payload.name ?? ''),
            description: String(payload.description ?? ''),
            category: (payload.category ?? 'toys') as ProductRow['category'],
            price: payload.price ?? '0.00',
            stock: payload.stock ?? 0,
            featured: Boolean(payload.featured),
            brandId: payload.brandId ?? null,
            createdAt: now().toISOString(),
            updatedAt: now().toISOString(),
          }
          rows.push(row)
          return json(201, row)
        }
        const row = rows.find((candidate) => candidate.id === Number(idMatch?.[1]))
        if (!row) return json(404, { message: 'Product not found' })
        Object.assign(row, payload, { id: row.id, updatedAt: now().toISOString() })
        return json(200, row)
      })
      return
    }

    if (req.method === 'DELETE' && idMatch) {
      const index = rows.findIndex((candidate) => candidate.id === Number(idMatch[1]))
      if (index === -1) return json(404, { message: 'Product not found' })
      rows.splice(index, 1)
      return json(200, { deleted: true })
    }

    json(404, { message: 'Not found' })
  })

  return new Promise((resolve, reject) => {
    server.once('error', (error) => {
      reject(new Error(`Failed to start the products stub (API_EXAMPLE_URL). ${error.message}`))
    })
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        reject(new Error('Products stub did not bind a TCP port'))
        return
      }
      // Don't keep the test process alive on our own.
      server.unref()
      resolve({
        url: `http://127.0.0.1:${address.port}/products`,
        async [Symbol.asyncDispose]() {
          try {
            await new Promise<void>((done) => {
              server.close(() => done())
            })
          } catch {
            // Closing the stub must not fail the run.
          }
        },
      })
    })
  })
}

/**
 * Fail immediately when the products upstream is missing. A connection
 * error here is the signal; the suite should not sit on a request timeout.
 */
export async function assertProductsUpstream(url: string | undefined) {
  if (!url) {
    throw new Error(
      'API_EXAMPLE_URL is not set. `node ace test` starts an in-process products stub when it is unset. ' +
        'Set API_EXAMPLE_URL=http://127.0.0.1:3335/products only if apps/api-example is already running and seeded.'
    )
  }

  try {
    const response = await fetch(`${url}?limit=1`, { signal: AbortSignal.timeout(3000) })
    if (!response.ok) {
      throw new Error(`responded ${response.status}`)
    }
  } catch (error) {
    const cause = error instanceof Error ? error.message : String(error)
    throw new Error(
      `Products tests need a reachable ApiSource at API_EXAMPLE_URL (${url}). ` +
        'Leave API_EXAMPLE_URL unset to use the in-process stub, or start apps/api-example and point the variable at it. ' +
        `Cause: ${cause}`
    )
  }
}
