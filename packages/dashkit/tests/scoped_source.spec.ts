import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { ScopedSource, type DataSource, type ListParams } from '../src/index.ts'

interface Row {
  id: number
  postId: number
  body: string
}

test.group('ScopedSource', () => {
  test('forces the foreign key on list, create, and update, and hides other owners', async ({
    assert,
  }) => {
    const rows: Row[] = [
      { id: 1, postId: 7, body: 'mine' },
      { id: 2, postId: 8, body: 'theirs' },
    ]
    const calls: Array<{ method: string; args: unknown }> = []

    const inner: DataSource<Row> = {
      async list(params: ListParams) {
        calls.push({ method: 'list', args: params })
        const filtered = rows.filter((row) => {
          const wanted = params.filters?.postId
          return wanted === undefined || row.postId === wanted
        })
        return { rows: filtered, total: filtered.length, page: params.page, perPage: params.perPage }
      },
      async find(id) {
        return rows.find((row) => row.id === Number(id)) ?? null
      },
      async create(input) {
        calls.push({ method: 'create', args: input })
        return { id: 3, postId: input.postId as number, body: input.body as string }
      },
      async update(id, input) {
        calls.push({ method: 'update', args: { id, input } })
        return { id: Number(id), postId: input.postId as number, body: input.body as string }
      },
      async delete(id) {
        calls.push({ method: 'delete', args: id })
      },
    }

    const scoped = new ScopedSource(inner, 'postId', 7)

    const page = await scoped.list({ page: 1, perPage: 15, filters: { status: 'pending' } })
    assert.deepEqual(
      page.rows.map((row) => row.id),
      [1]
    )
    assert.deepEqual(calls[0], {
      method: 'list',
      args: { page: 1, perPage: 15, filters: { status: 'pending', postId: 7 } },
    })

    assert.isNull(await scoped.find(2))
    assert.equal((await scoped.find(1))?.body, 'mine')

    await scoped.create({ body: 'new', postId: 8 })
    assert.deepEqual(calls[1], { method: 'create', args: { body: 'new', postId: 7 } })

    await scoped.update(1, { body: 'edited', postId: 8 })
    assert.deepEqual(calls[2], {
      method: 'update',
      args: { id: 1, input: { body: 'edited', postId: 7 } },
    })

    await assert.rejects(() => scoped.update(2, { body: 'nope' }))
    await assert.rejects(() => scoped.delete(2))

    await scoped.delete(1)
    assert.deepEqual(calls[3], { method: 'delete', args: 1 })
  })

  test('passes filter callbacks through and strips one on the foreign key', async ({ assert }) => {
    const calls: ListParams[] = []
    const inner: DataSource<Row> = {
      async list(params) {
        calls.push(params)
        return { rows: [], total: 0, page: params.page, perPage: params.perPage }
      },
      async find() {
        return null
      },
      async create(input) {
        return { id: 1, postId: input.postId as number, body: '' }
      },
      async update(id) {
        return { id: Number(id), postId: 7, body: '' }
      },
      async delete() {},
    }

    const statusQuery = () => {}
    const scopeQuery = () => {}
    await new ScopedSource(inner, 'postId', 7).list({
      page: 1,
      perPage: 15,
      filters: { status: ['pending', 'spam'], postId: 9 },
      filterQueries: { status: statusQuery, postId: scopeQuery },
    })

    assert.deepEqual(calls[0].filters, { status: ['pending', 'spam'], postId: 7 })
    assert.strictEqual(calls[0].filterQueries?.status, statusQuery)
    assert.isUndefined(calls[0].filterQueries?.postId)
  })

  test('keeps the owner id and drops a date range on the foreign key', async ({ assert }) => {
    const calls: ListParams[] = []
    const inner: DataSource<Row> = {
      async list(params) {
        calls.push(params)
        return { rows: [], total: 0, page: params.page, perPage: params.perPage }
      },
      async find() {
        return null
      },
      async create(input) {
        return { id: 1, postId: input.postId as number, body: '' }
      },
      async update(id) {
        return { id: Number(id), postId: 7, body: '' }
      },
      async delete() {},
    }

    const published = {
      column: 'published_at',
      from: { operator: '>=' as const, at: DateTime.fromISO('2026-10-01T00:00:00.000Z') },
    }
    await new ScopedSource(inner, 'postId', 7).list({
      page: 1,
      perPage: 15,
      filters: { publishedAt: { from: '2026-10-01', until: null }, postId: 9 },
      dateRanges: {
        publishedAt: published,
        postId: {
          column: 'post_id',
          from: { operator: '>=', at: DateTime.fromISO('2026-01-01T00:00:00.000Z') },
        },
      },
    })

    assert.equal(calls[0].filters?.postId, 7)
    assert.isUndefined(calls[0].dateRanges?.postId)
    assert.strictEqual(calls[0].dateRanges?.publishedAt, published)
  })

  test('passes options and optionLabels through to the inner source', async ({ assert }) => {
    const calls: unknown[] = []
    const scope = () => {}
    const inner: DataSource<Row> = {
      async list(params) {
        return { rows: [], total: 0, page: params.page, perPage: params.perPage }
      },
      async find() {
        return null
      },
      async create(input) {
        return { id: 1, postId: input.postId as number, body: '' }
      },
      async update(id) {
        return { id: Number(id), postId: 7, body: '' }
      },
      async delete() {},
      async options(field, query, opts) {
        calls.push({ method: 'options', field, query, opts })
        return [{ value: 1, label: 'Dana' }]
      },
      async optionLabels(field, values, opts) {
        calls.push({ method: 'optionLabels', field, values, opts })
        return new Map([['1', 'Dana']])
      },
    }

    const scoped = new ScopedSource(inner, 'postId', 7)
    const options = await scoped.options('authorId', 'da', { scope, limit: 20 })
    const labels = await scoped.optionLabels('authorId', ['1', '2'], { scope })

    assert.deepEqual(options, [{ value: 1, label: 'Dana' }])
    assert.isNotNull(labels)
    assert.equal(labels!.get('1'), 'Dana')
    assert.deepEqual(calls, [
      { method: 'options', field: 'authorId', query: 'da', opts: { scope, limit: 20 } },
      { method: 'optionLabels', field: 'authorId', values: ['1', '2'], opts: { scope } },
    ])
  })

  test('passes relation capabilities through to the inner source', async ({ assert }) => {
    const inner: DataSource<Row> = {
      async list(params) {
        return { rows: [], total: 0, page: params.page, perPage: params.perPage }
      },
      async find() {
        return null
      },
      async create(input) {
        return { id: 1, postId: input.postId as number, body: '' }
      },
      async update(id) {
        return { id: Number(id), postId: 7, body: '' }
      },
      async delete() {},
      hasRelation: (key) => key === 'authorId',
      relationKeyType: () => 'string',
      supportsLookupCallbacks: true,
      reservedFilterKeys: ['q'],
    }

    const scoped = new ScopedSource(inner, 'postId', 7)
    assert.isTrue(scoped.hasRelation('authorId'))
    assert.isFalse(scoped.hasRelation('sku'))
    assert.equal(scoped.relationKeyType('authorId'), 'string')
    assert.isTrue(scoped.supportsLookupCallbacks)
    assert.deepEqual(scoped.reservedFilterKeys, ['q'])
    assert.isNull(await scoped.optionLabels('authorId', ['1']))
  })

  test('count keeps the owner foreign key when the inner source can count', async ({ assert }) => {
    const seen: ListParams[] = []
    const inner: DataSource<Row> = {
      async list(params) {
        return { rows: [], total: 0, page: params.page, perPage: params.perPage }
      },
      async find() {
        return null
      },
      async create(input) {
        return { id: 1, postId: input.postId as number, body: '' }
      },
      async update(id) {
        return { id: Number(id), postId: 7, body: '' }
      },
      async delete() {},
      async count(params) {
        seen.push(params)
        return 3
      },
    }

    const total = await new ScopedSource(inner, 'postId', 7).count({
      page: 1,
      perPage: 1,
      filters: { status: 'pending' },
    })

    assert.equal(total, 3)
    assert.deepEqual(seen[0]?.filters, { status: 'pending', postId: 7 })
  })

  test('keeps group on the list params beside the owner filter', async ({ assert }) => {
    const calls: ListParams[] = []
    const inner: DataSource<Row> = {
      async list(params) {
        calls.push(params)
        return { rows: [], total: 0, page: params.page, perPage: params.perPage }
      },
      async find() {
        return null
      },
      async create(input) {
        return { id: 1, postId: input.postId as number, body: '' }
      },
      async update(id) {
        return { id: Number(id), postId: 7, body: '' }
      },
      async delete() {},
    }

    await new ScopedSource(inner, 'postId', 7).list({
      page: 1,
      perPage: 15,
      sort: { key: 'body', dir: 'asc' },
      group: { key: 'status', dir: 'desc', preload: 'author' },
    })

    assert.deepEqual(calls[0]?.group, { key: 'status', dir: 'desc', preload: 'author' })
    assert.deepEqual(calls[0]?.sort, { key: 'body', dir: 'asc' })
    assert.equal(calls[0]?.filters?.postId, 7)
  })

  test('aggregate keeps the owner filter and does not add a page or a sort', async ({ assert }) => {
    const seen: Array<Record<string, unknown>> = []
    const inner: DataSource<Row> = {
      async list(params) {
        return { rows: [], total: 0, page: params.page, perPage: params.perPage }
      },
      async find() {
        return null
      },
      async create() {
        throw new Error('unused')
      },
      async update() {
        throw new Error('unused')
      },
      async delete() {},
      async aggregate(params) {
        seen.push(params)
        return { a0: 4 }
      },
    }

    const values = await new ScopedSource(inner, 'postId', 7).aggregate!({
      search: 'alp',
      filters: { status: 'published' },
      aggregates: [{ alias: 'a0', fn: 'sum', column: 'price' }],
    })

    assert.deepEqual(values, { a0: 4 })
    assert.deepEqual(seen, [
      {
        search: 'alp',
        filters: { status: 'published', postId: 7 },
        aggregates: [{ alias: 'a0', fn: 'sum', column: 'price' }],
      },
    ])
  })

  test('a scoped source omits aggregate when the inner source has none', ({ assert }) => {
    const inner: DataSource<Row> = {
      async list(params) {
        return { rows: [], total: 0, page: params.page, perPage: params.perPage }
      },
      async find() {
        return null
      },
      async create() {
        throw new Error('unused')
      },
      async update() {
        throw new Error('unused')
      },
      async delete() {},
    }

    assert.isUndefined(new ScopedSource(inner, 'postId', 7).aggregate)
  })
})
