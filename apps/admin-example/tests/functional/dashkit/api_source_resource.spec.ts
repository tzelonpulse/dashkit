import { createServer, type Server } from 'node:http'
import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import testUtils from '@adonisjs/core/services/test_utils'
import { ApiSource, column, defineResource, field, section } from '@tzelonpulse/dashkit'
import dashkit from '@tzelonpulse/dashkit/services/main'
import User from '#models/user'

interface ProductRow {
  id: number
  name: string
  category: string
}

function makeProductsApi() {
  const rows: ProductRow[] = Array.from({ length: 12 }, (_, index) => ({
    id: index + 1,
    name: `Product ${String(index + 1).padStart(2, '0')}`,
    category: index % 2 === 0 ? 'electronics' : 'kitchen',
  }))
  const seen: string[] = []

  const server = createServer((req, res) => {
    seen.push(`${req.method} ${req.url}`)
    const url = new URL(req.url!, 'http://localhost')
    const idMatch = url.pathname.match(/^\/products\/(\d+)$/)

    function json(status: number, body: unknown) {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }

    if (req.method === 'GET' && url.pathname === '/products') {
      const q = url.searchParams.get('q')?.toLowerCase()
      const filtered = q ? rows.filter((row) => row.name.toLowerCase().includes(q)) : rows
      const skip = Number(url.searchParams.get('skip') ?? 0)
      const limit = Number(url.searchParams.get('limit') ?? 10)
      return json(200, { items: filtered.slice(skip, skip + limit), total: filtered.length })
    }
    if (req.method === 'GET' && idMatch) {
      const row = rows.find((candidate) => candidate.id === Number(idMatch[1]))
      return row ? json(200, row) : json(404, {})
    }
    if (req.method === 'PUT' && idMatch) {
      const chunks: Buffer[] = []
      req.on('data', (chunk) => chunks.push(chunk))
      req.on('end', () => {
        const row = rows.find((candidate) => candidate.id === Number(idMatch[1]))
        if (!row) return json(404, {})
        Object.assign(row, JSON.parse(Buffer.concat(chunks).toString()))
        json(200, row)
      })
      return
    }
    json(404, {})
  })

  return { server, rows, seen }
}

test.group('Dashkit resource over ApiSource (no Lucid anywhere)', (group) => {
  let server: Server
  let rows: ProductRow[]
  let seen: string[]

  group.setup(async () => {
    await testUtils.db().migrate()

    const api = makeProductsApi()
    server = api.server
    rows = api.rows
    seen = api.seen
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as { port: number }

    // registered at runtime like any resource — everything below `source`
    // is byte-for-byte the same DSL as a Lucid-backed one (§2.5.4)
    dashkit.register([
      defineResource({
        name: 'products-test',
        nav: { hidden: true },
        source: new ApiSource(`http://127.0.0.1:${port}/products`),
        transformer: (product) => ({ name: product.name, category: product.category }),
        validator: vine.object({
          name: vine.string().minLength(1),
          category: vine.enum(['electronics', 'kitchen']),
        }),
        form: () => [
          section('Product', { columns: 2 }, [
            field.text('name'),
            field.select('category').options([
              { value: 'electronics', label: 'Electronics' },
              { value: 'kitchen', label: 'Kitchen' },
            ]),
          ]),
        ],
        table: () => [column('name').sortable(), column('category').badge()],
        perPageOptions: [5, 10],
        defaultPerPage: 10,
      }),
    ])

    return () => {
      server.close()
    }
  })

  group.each.setup(() => testUtils.db().withGlobalTransaction())

  async function createAdmin() {
    return User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
  }

  test('index paginates and searches through the upstream API', async ({ client, assert }) => {
    const admin = await createAdmin()

    const response = await client
      .get('/admin/products-test')
      .qs({ page: 2, perPage: 5 })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as any
    assert.equal(table.pagination.total, 12)
    assert.equal(table.pagination.lastPage, 3)
    assert.equal(table.rows[0].values.name, 'Product 06')

    const searched = await client
      .get('/admin/products-test')
      .qs({ q: 'product 1' })
      .withInertia()
      .loginAs(admin)
    // Product 10, 11, 12
    assert.equal((searched.inertiaProps.table as any).pagination.total, 3)
  })

  test('an undeclared page size falls back and the upstream limit is the resolved size', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const before = seen.length

    const response = await client
      .get('/admin/products-test')
      .qs({ perPage: '7' })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as any
    assert.equal(table.pagination.perPage, 10)
    assert.equal(table.pagination.total, 12)
    assert.equal(table.pagination.lastPage, 2)
    assert.lengthOf(table.rows, 10)
    assert.deepEqual(table.pagination.options, [5, 10])
    assert.equal(table.pagination.defaultPerPage, 10)

    const listUrl = seen.slice(before).find((url) => url.startsWith('GET /products?'))
    assert.include(listUrl, 'limit=10')
  })

  test('edit renders API row values; update PUTs through the source', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const edit = await client.get('/admin/products-test/3/edit').withInertia().loginAs(admin)
    const schema = edit.inertiaProps.schema as any
    const byKey = Object.fromEntries(
      schema.layout[0].children.map((child: any) => [child.key, child])
    )
    assert.equal(byKey.name.value, 'Product 03')
    assert.equal(byKey.category.value, 'electronics')

    const update = await client
      .put('/admin/products-test/3')
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({ name: 'Renamed remotely', category: 'kitchen' })

    update.assertStatus(200)
    assert.equal(rows[2].name, 'Renamed remotely')
    assert.equal(rows[2].category, 'kitchen')
  })
})
