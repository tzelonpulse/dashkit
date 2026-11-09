import { test } from '@japa/runner'
import type { LucidModel, ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import { DateTime } from 'luxon'
import vine from '@vinejs/vine'
import {
  buildTable,
  column,
  defineResource,
  group,
  LucidSource,
  type DataSource,
  type ListParams,
} from '../src/index.ts'
import { orderByNullsLast } from '../src/data_source/lucid_source.ts'
import { groupValue } from '../src/groups.ts'

interface Row {
  id: number
  status: string | null
  qty: number
  publishedAt: DateTime | null
}

function makeSource(rows: Row[]) {
  const calls: ListParams[] = []
  const source: DataSource<Row> = {
    async list(params) {
      calls.push(params)
      return { rows, total: rows.length, page: params.page, perPage: params.perPage }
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
  return { source, calls }
}

function makeResource(
  source: DataSource<Row>,
  groups: () => ReturnType<typeof group>[]
) {
  return defineResource({
    name: 'widgets',
    source,
    transformer: (row) => ({ status: row.status, qty: row.qty }),
    validator: vine.compile(vine.object({})),
    form: () => [],
    table: () => [column('status').badge(), column('qty').number().sortable()],
    groups,
  })
}

const rows: Row[] = [
  { id: 1, status: null, qty: 3, publishedAt: DateTime.fromISO('2026-03-15T15:04:00.000Z') },
  { id: 2, status: 'draft', qty: 3, publishedAt: DateTime.fromISO('2026-03-15T15:04:00.000Z') },
]

test.group('table grouping', () => {
  test('an unknown group key and a bad groupDir are ignored', async ({ assert }) => {
    const { source, calls } = makeSource(rows)
    const resource = makeResource(source, () => [group('status').label('Status')])

    const unknown = await buildTable(resource, {
      page: 1,
      perPage: 10,
      prefix: '/admin',
      group: { key: 'nope', dir: 'desc' },
    })
    assert.isNull(unknown.group)
    assert.notProperty(calls[0], 'group')
    assert.notProperty(unknown.rows[0], '__group')

    const badDir = await buildTable(resource, {
      page: 1,
      perPage: 10,
      prefix: '/admin',
      sort: { key: 'qty', dir: 'desc' },
      group: { key: 'status', dir: 'sideways' },
    })
    assert.deepEqual(badDir.group, { key: 'status', dir: 'asc' })
    assert.deepEqual(calls[1]?.group, { key: 'status', dir: 'asc' })
    assert.deepEqual(calls[1]?.sort, { key: 'qty', dir: 'desc' })

    const descending = await buildTable(resource, {
      page: 1,
      perPage: 10,
      prefix: '/admin',
      group: { key: 'status', dir: 'desc' },
    })
    assert.deepEqual(descending.group, { key: 'status', dir: 'desc' })
    assert.deepEqual(calls[2]?.group, { key: 'status', dir: 'desc' })
  })

  test('each row carries __group, a null value is titled None, and titleFrom titles the rest', async ({
    assert,
  }) => {
    const { source, calls } = makeSource(rows)
    const table = await buildTable(
      makeResource(source, () => [
        group('status')
          .label('Status')
          .titleFrom((row: Row) => `S:${row.status}`),
      ]),
      { page: 1, perPage: 10, prefix: '/admin', group: { key: 'status', dir: 'asc' } }
    )

    assert.deepEqual(
      table.groups,
      [{ key: 'status', label: 'Status' }]
    )
    assert.deepEqual(calls[0]?.group, { key: 'status', dir: 'asc' })
    assert.deepEqual(table.rows.map((row) => row.__group), [
      { value: null, title: 'None' },
      { value: 'draft', title: 'S:draft' },
    ])
  })

  test('a number and a DateTime group value are stable strings', async ({ assert }) => {
    const { source } = makeSource(rows)
    const byQty = await buildTable(makeResource(source, () => [group('qty')]), {
      page: 1,
      perPage: 10,
      prefix: '/admin',
      group: { key: 'qty', dir: '' },
    })
    assert.strictEqual(byQty.rows[0]?.__group?.value, '3')
    assert.strictEqual(byQty.rows[0]?.__group?.value, byQty.rows[1]?.__group?.value)

    const byDate = await buildTable(makeResource(source, () => [group('publishedAt')]), {
      page: 1,
      perPage: 10,
      prefix: '/admin',
      group: { key: 'publishedAt', dir: 'asc' },
    })
    const iso = rows[0].publishedAt?.toUTC().toISO()
    assert.strictEqual(byDate.rows[0]?.__group?.value, iso)
    assert.strictEqual(byDate.rows[0]?.__group?.value, byDate.rows[1]?.__group?.value)
  })

  test('titleFrom must be a synchronous function that returns a string', async ({ assert }) => {
    const asyncTitle = async () => 'later'
    assert.throws(
      () => group('status').titleFrom(asyncTitle as unknown as (row: any) => string),
      /group\("status"\)\.titleFrom\(\) must be synchronous/
    )

    const { source } = makeSource(rows)
    await assert.rejects(
      () =>
        buildTable(
          makeResource(source, () => [
            group('status').titleFrom(() => 1 as unknown as string),
          ]),
          { page: 1, perPage: 10, prefix: '/admin', group: { key: 'status', dir: 'asc' } }
        ),
      /titleFrom\(\) must return a string/
    )
  })

  test('a column key starting with __ throws', ({ assert }) => {
    const { source } = makeSource(rows)
    assert.throws(
      () =>
        defineResource({
          name: 'widgets',
          source,
          transformer: () => ({}),
          validator: vine.compile(vine.object({})),
          form: () => [],
          table: () => [column('__secret')],
        }),
      /column key "__secret" is reserved/
    )
  })

  test('LucidSource rejects an unknown group column and a missing preload', ({ assert }) => {
    const source = new LucidSource({
      name: 'Widget',
      $hasColumn(name: string) {
        return name === 'authorId'
      },
      $getColumn(name: string) {
        return name === 'authorId' ? { columnName: 'author_id' } : undefined
      },
      $getRelation(name: string) {
        if (name === 'author') return { type: 'belongsTo' }
        throw new Error(`missing ${name}`)
      },
    } as unknown as LucidModel)

    assert.throws(
      () =>
        defineResource({
          name: 'widgets',
          source,
          transformer: () => ({}),
          validator: vine.compile(vine.object({})),
          form: () => [],
          groups: () => [group('status')],
        }),
      /has no column "status"/
    )
    assert.throws(
      () =>
        defineResource({
          name: 'widgets',
          source,
          transformer: () => ({}),
          validator: vine.compile(vine.object({})),
          form: () => [],
          groups: () => [group('authorId').preload('category')],
        }),
      /has no relation "category"/
    )
    defineResource({
      name: 'widgets',
      source,
      transformer: () => ({}),
      validator: vine.compile(vine.object({})),
      form: () => [],
      groups: () => [group('authorId').preload('author')],
    })
  })

  test('nulls last SQL keeps the column bound on postgres, sqlite, and mysql', ({ assert }) => {
    function record(dialect: string) {
      const calls: Array<{ sql?: string; bindings?: unknown[]; column?: string; dir?: string }> = []
      const query = {
        client: { dialect: { name: dialect } },
        orderByRaw(sql: string, bindings?: unknown[]) {
          calls.push({ sql, bindings })
          return query
        },
        orderBy(column: string, dir: 'asc' | 'desc') {
          calls.push({ column, dir })
          return query
        },
      }
      return { query: query as unknown as ModelQueryBuilderContract<LucidModel>, calls }
    }

    for (const dialect of ['postgres', 'better-sqlite3', 'sqlite3', 'libsql']) {
      const { query, calls } = record(dialect)
      orderByNullsLast(query, 'status', 'desc')
      assert.deepEqual(calls, [{ sql: '?? desc nulls last', bindings: ['status'] }])
      assert.notInclude(calls[0]?.sql, 'status')
    }

    for (const dialect of ['mysql', 'mysql2']) {
      const { query, calls } = record(dialect)
      orderByNullsLast(query, 'author_id', 'asc')
      assert.deepEqual(calls, [
        { sql: '?? is null', bindings: ['author_id'] },
        { column: 'author_id', dir: 'asc' },
      ])
      assert.notInclude(calls[0]?.sql, 'author_id')
    }
  })

  test('an unsupported dialect throws instead of emitting mysql null ordering', ({ assert }) => {
    function queryFor(dialect: string) {
      return {
        client: { dialect: { name: dialect } },
        orderByRaw() {
          return this
        },
        orderBy() {
          return this
        },
      } as unknown as ModelQueryBuilderContract<LucidModel>
    }

    for (const dialect of ['oracle', 'mssql']) {
      assert.throws(
        () => orderByNullsLast(queryFor(dialect), 'status', 'asc'),
        new RegExp(`grouping isn't supported on dialect "${dialect}"`)
      )
    }
  })

  test('a boolean column groups 1, 0, true, and false as the strings true and false', async ({
    assert,
  }) => {
    assert.equal(groupValue(1, { boolean: true }), 'true')
    assert.equal(groupValue(0, { boolean: true }), 'false')
    assert.equal(groupValue(true, { boolean: true }), 'true')
    assert.equal(groupValue(false, { boolean: true }), 'false')
    assert.equal(groupValue('1', { boolean: true }), 'true')
    assert.equal(groupValue('0', { boolean: true }), 'false')
    assert.equal(groupValue(1), '1')
    assert.equal(groupValue(0), '0')

    const featured = [
      { id: 1, status: 'draft', qty: 1, publishedAt: null, featured: 1 },
      { id: 2, status: 'draft', qty: 0, publishedAt: null, featured: 0 },
      { id: 3, status: 'draft', qty: 1, publishedAt: null, featured: true },
      { id: 4, status: 'draft', qty: 0, publishedAt: null, featured: false },
    ]
    const calls: ListParams[] = []
    const source: DataSource<(typeof featured)[number]> = {
      async list(params) {
        calls.push(params)
        return { rows: featured, total: featured.length, page: params.page, perPage: params.perPage }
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
    const table = await buildTable(
      defineResource({
        name: 'flags',
        source,
        transformer: (row) => ({ featured: row.featured }),
        validator: vine.compile(vine.object({})),
        form: () => [],
        table: () => [column('featured').boolean()],
        groups: () => [group('featured')],
      }),
      { page: 1, perPage: 10, prefix: '/admin', group: { key: 'featured', dir: 'asc' } }
    )

    assert.deepEqual(
      table.rows.map((row) => row.__group),
      [
        { value: 'true', title: 'true' },
        { value: 'false', title: 'false' },
        { value: 'true', title: 'true' },
        { value: 'false', title: 'false' },
      ]
    )
  })

  test('two resources on one source preload only the relation for that request', async ({
    assert,
  }) => {
    const preloads: Array<string | undefined> = []
    const source = new LucidSource({
      name: 'Widget',
      primaryKey: 'id',
      $hasColumn() {
        return true
      },
      $getColumn(name: string) {
        return { columnName: name === 'authorId' ? 'author_id' : name }
      },
      $getRelation(name: string) {
        if (name === 'author' || name === 'editor') return { type: 'belongsTo' }
        throw new Error(`missing ${name}`)
      },
      query() {
        const called: string[] = []
        const builder = {
          client: { dialect: { name: 'postgres' } },
          orderByRaw() {
            return builder
          },
          orderBy() {
            return builder
          },
          preload(name: string) {
            called.push(name)
            return builder
          },
          async paginate() {
            preloads.push(called[0])
            return { all: () => [], total: 0 }
          },
        }
        return builder
      },
    } as unknown as LucidModel)

    const resource = (name: string, groups: () => ReturnType<typeof group>[]) =>
      defineResource({
        name,
        source,
        transformer: () => ({}),
        validator: vine.compile(vine.object({})),
        form: () => [],
        table: () => [column('status'), column('authorId')],
        groups,
      })

    const byAuthor = resource('by-author', () => [group('authorId').preload('author')])
    const byEditor = resource('by-editor', () => [group('authorId').preload('editor')])
    const byStatus = resource('by-status', () => [group('status')])
    const options = { page: 1, perPage: 10, prefix: '/admin' }

    await buildTable(byAuthor, { ...options, group: { key: 'authorId', dir: 'asc' } })
    await buildTable(byEditor, { ...options, group: { key: 'authorId', dir: 'asc' } })
    await buildTable(byStatus, { ...options, group: { key: 'status', dir: 'asc' } })
    await buildTable(byAuthor, { ...options, group: { key: 'authorId', dir: 'asc' } })

    assert.deepEqual(preloads, ['author', 'editor', undefined, 'author'])
  })

  test('a source that replaces sort drops the user sort and disables headers', async ({ assert }) => {
    const { source, calls } = makeSource(rows)
    source.groupReplacesSort = true
    const table = await buildTable(makeResource(source, () => [group('status').label('Status')]), {
      page: 1,
      perPage: 10,
      prefix: '/admin',
      sort: { key: 'qty', dir: 'desc' },
      group: { key: 'status', dir: 'asc' },
    })

    assert.isNull(table.sort)
    assert.isFalse(table.columns.find((column) => column.key === 'qty')?.sortable)
    assert.deepEqual(calls[0]?.group, { key: 'status', dir: 'asc' })
    assert.notProperty(calls[0], 'sort')
  })
})
