import { createServer, type Server } from 'node:http'
import { test } from '@japa/runner'
import { ApiSource } from '../src/index.ts'

interface ProductRow {
  id: number
  name: string
  category: string
}

/**
 * A tiny in-process API implementing the ApiSource REST conventions —
 * the same contract apps/api-example exposes for real.
 */
function makeApi() {
  let nextId = 4
  const rows: ProductRow[] = [
    { id: 1, name: 'Keyboard', category: 'electronics' },
    { id: 2, name: 'Kettle', category: 'kitchen' },
    { id: 3, name: 'Keychain', category: 'accessories' },
  ]
  const requests: Array<{ method: string; url: string }> = []

  const server = createServer((req, res) => {
    requests.push({ method: req.method!, url: req.url! })
    const url = new URL(req.url!, 'http://localhost')
    const idMatch = url.pathname.match(/^\/products\/(\d+)$/)

    function json(status: number, body: unknown) {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }

    async function readBody(): Promise<Record<string, unknown>> {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk as Buffer)
      return JSON.parse(Buffer.concat(chunks).toString() || '{}')
    }

    if (req.method === 'GET' && url.pathname === '/products') {
      const q = url.searchParams.get('q')?.toLowerCase()
      let filtered = q ? rows.filter((row) => row.name.toLowerCase().includes(q)) : [...rows]
      const sort = url.searchParams.get('sort')
      if (sort) {
        const dir = url.searchParams.get('dir') === 'desc' ? -1 : 1
        filtered.sort((a, b) =>
          String(a[sort as keyof ProductRow]).localeCompare(String(b[sort as keyof ProductRow])) * dir
        )
      }
      const skip = Number(url.searchParams.get('skip') ?? 0)
      const limit = Number(url.searchParams.get('limit') ?? 10)
      return json(200, { items: filtered.slice(skip, skip + limit), total: filtered.length })
    }

    if (req.method === 'GET' && url.pathname.startsWith('/products/rel/')) {
      return json(200, {
        items: rows.map((row) => ({ value: row.id, label: row.name })),
      })
    }

    if (req.method === 'GET' && idMatch) {
      const row = rows.find((candidate) => candidate.id === Number(idMatch[1]))
      return row ? json(200, row) : json(404, { message: 'not found' })
    }

    if (req.method === 'POST' && url.pathname === '/products') {
      void readBody().then((body) => {
        const row = { id: nextId++, ...body } as ProductRow
        rows.push(row)
        json(201, row)
      })
      return
    }

    if (req.method === 'PUT' && idMatch) {
      void readBody().then((body) => {
        const row = rows.find((candidate) => candidate.id === Number(idMatch[1]))
        if (!row) return json(404, { message: 'not found' })
        Object.assign(row, body)
        json(200, row)
      })
      return
    }

    if (req.method === 'DELETE' && idMatch) {
      const index = rows.findIndex((candidate) => candidate.id === Number(idMatch[1]))
      if (index === -1) return json(404, { message: 'not found' })
      rows.splice(index, 1)
      return json(200, { deleted: true })
    }

    json(404, { message: 'no route' })
  })

  return { server, rows, requests }
}

async function listen(server: Server): Promise<string> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address() as { port: number }
  return `http://127.0.0.1:${address.port}/products`
}

test.group('ApiSource', (group) => {
  let server: Server
  group.each.teardown(() => {
    server?.close()
  })

  test('list maps ListParams to skip/limit/q/sort and reads items+total', async ({ assert }) => {
    const api = makeApi()
    server = api.server
    const source = new ApiSource(await listen(server))

    const page = await source.list({
      page: 2,
      perPage: 2,
      search: 'ke',
      sort: { key: 'name', dir: 'desc' },
    })

    assert.equal(page.total, 3)
    assert.equal(page.page, 2)
    assert.lengthOf(page.rows, 1)
    // desc by name (locale order): Keychain, Keyboard | page 2 → Kettle
    assert.equal((page.rows[0] as unknown as ProductRow).name, 'Kettle')

    const listRequest = api.requests.find((request) => request.url.includes('skip='))
    assert.include(listRequest!.url, 'skip=2')
    assert.include(listRequest!.url, 'limit=2')
    assert.include(listRequest!.url, 'q=ke')
    assert.include(listRequest!.url, 'sort=name')
    assert.include(listRequest!.url, 'dir=desc')
  })

  test('a group is sent as the only sort and the user sort is dropped', async ({ assert }) => {
    const api = makeApi()
    server = api.server
    const source = new ApiSource(await listen(server))

    await source.list({
      page: 1,
      perPage: 10,
      sort: { key: 'name', dir: 'desc' },
      group: { key: 'category', dir: 'asc', preload: 'brand' },
    })

    const listRequest = api.requests.find((request) => request.url.includes('skip='))
    assert.include(listRequest!.url, 'sort=category')
    assert.include(listRequest!.url, 'dir=asc')
    assert.notInclude(listRequest!.url, 'sort=name')
    assert.notInclude(listRequest!.url, 'name')
    assert.notInclude(listRequest!.url, 'preload')
    assert.notInclude(listRequest!.url, 'brand')
  })

  test('forwards ternary and multi-select values and ignores query callbacks', async ({
    assert,
  }) => {
    const api = makeApi()
    server = api.server
    const source = new ApiSource(await listen(server))
    let called = false

    await source.list({
      page: 1,
      perPage: 10,
      filters: { featured: true, category: ['electronics', 'toys'] },
      filterQueries: {
        featured: () => {
          called = true
        },
      },
    })

    await source.list({
      page: 1,
      perPage: 10,
      filters: { featured: false },
    })

    const urls = api.requests.map((request) => decodeURIComponent(request.url))
    const multi = urls.find((url) => url.includes('category[]='))
    assert.exists(multi)
    assert.include(multi!, 'featured=true')
    assert.include(multi!, 'category[]=electronics')
    assert.include(multi!, 'category[]=toys')
    assert.equal(multi!.split('category[]=').length - 1, 2)
    assert.include(urls[1], 'featured=false')
    assert.isFalse(called)
  })

  test('find returns the row, and null on 404', async ({ assert }) => {
    const api = makeApi()
    server = api.server
    const source = new ApiSource(await listen(server))

    const found = (await source.find(2)) as unknown as ProductRow
    assert.equal(found.name, 'Kettle')
    assert.isNull(await source.find(999))
  })

  test('create, update and delete round-trip against the upstream', async ({ assert }) => {
    const api = makeApi()
    server = api.server
    const source = new ApiSource(await listen(server))

    const created = (await source.create({
      name: 'Kite',
      category: 'toys',
    })) as unknown as ProductRow
    assert.equal(created.id, 4)

    const updated = (await source.update(created.id, {
      name: 'Box kite',
    })) as unknown as ProductRow
    assert.equal(updated.name, 'Box kite')

    await source.delete(created.id)
    assert.isNull(await source.find(created.id))
  })

  test('forwards relation values, including _none, and ignores lookup options', async ({
    assert,
  }) => {
    const api = makeApi()
    server = api.server
    const source = new ApiSource(await listen(server))
    let scoped = false

    await source.list({
      page: 1,
      perPage: 10,
      filters: { authorId: ['_none', '7', '9'] },
    })

    await source.options('authorId', 'dan', {
      scope: () => {
        scoped = true
      },
      label: () => 'unused',
      limit: 5,
    })

    const urls = api.requests.map((request) => decodeURIComponent(request.url))
    const listed = urls.find((url) => url.includes('authorId[]='))
    assert.exists(listed)
    assert.include(listed!, 'authorId[]=_none')
    assert.include(listed!, 'authorId[]=7')
    assert.include(listed!, 'authorId[]=9')
    const lookup = urls.find((url) => url.includes('/products/rel/authorId'))
    assert.exists(lookup)
    assert.include(lookup!, 'q=dan')
    assert.include(lookup!, 'limit=5')
    assert.isFalse(scoped)
    assert.isFalse(source.hasRelation('authorId'))
    assert.isTrue(
      new ApiSource('http://example.test/products', { relations: { authorId: {} } }).hasRelation(
        'authorId'
      )
    )
  })

  test('caps options at 20 when the upstream ignores limit', async ({ assert }) => {
    const requests: string[] = []
    const brands = Array.from({ length: 30 }, (_, index) => ({
      value: index + 1,
      label: `Brand ${index + 1}`,
    }))
    const local = createServer((req, res) => {
      requests.push(req.url ?? '')
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ items: brands }))
    })
    server = local
    const source = new ApiSource(await listen(local))

    const options = await source.options('brandId', '')
    assert.lengthOf(options, 20)
    assert.equal(options[0].label, 'Brand 1')
    assert.include(decodeURIComponent(requests[0]), 'limit=20')
  })

  test('optionLabels is one request for every selected id', async ({ assert }) => {
    const requests: string[] = []
    const local = createServer((req, res) => {
      requests.push(req.url ?? '')
      const url = new URL(req.url ?? '/', 'http://localhost')
      if (url.pathname.endsWith('/brandId/labels')) {
        const ids = url.searchParams.getAll('id')
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(
          JSON.stringify({
            items: ids.map((id) => ({ value: Number(id), label: `Brand ${id}` })),
          })
        )
        return
      }
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ message: 'missing' }))
    })
    server = local
    const source = new ApiSource(await listen(local))

    const labels = await source.optionLabels('brandId', ['1', '4', '9'])
    assert.equal(requests.length, 1)
    const url = decodeURIComponent(requests[0])
    assert.include(url, '/rel/brandId/labels')
    assert.include(url, 'id=1')
    assert.include(url, 'id=4')
    assert.include(url, 'id=9')
    assert.equal(labels?.get('1'), 'Brand 1')
    assert.equal(labels?.get('9'), 'Brand 9')
    assert.equal(labels?.size, 3)

    assert.isNull(await source.optionLabels('missing', ['1']))
  })
})
