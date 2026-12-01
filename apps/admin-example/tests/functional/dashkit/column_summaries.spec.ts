import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import { assertRowsInclude } from '@tzelonpulse/dashkit/testing'
import Post from '#models/post'
import User from '#models/user'

interface Summary {
  kind: string
  label: string
  value: number | null
}

interface SummaryTable {
  summaries?: Record<string, Summary[]>
  rows: unknown[]
}

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

function summary(table: SummaryTable, column: string, kind: string): number | null {
  const item = table.summaries?.[column]?.find((entry) => entry.kind === kind)
  if (!item) throw new Error(`missing ${kind} summary on ${column}`)
  return item.value
}

test.group('Dashkit column summaries', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('a sum over filtered and searched posts equals the hand-computed total', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const fixtures = [
      { title: 'Alpha desk', status: 'published' as const, price: '10.00' },
      { title: 'Alpine lamp', status: 'published' as const, price: '20.00' },
      { title: 'Beta shelf', status: 'published' as const, price: '100.00' },
      { title: 'Alpha draft', status: 'draft' as const, price: '50.00' },
    ]
    await Post.createMany(
      fixtures.map((row) => ({
        ...row,
        body: null,
        publishedAt: null,
        visibility: 'public' as const,
      }))
    )
    const matched = fixtures.filter(
      (row) => row.status === 'published' && row.title.toLowerCase().includes('alp')
    )
    const expectedSum = matched.reduce((total, row) => total + Number(row.price), 0)
    const expectedAvg = expectedSum / matched.length

    const response = await client
      .get('/admin/posts')
      .qs({ q: 'alp', filter: { status: 'published', visibility: '' } })
      .withInertia()
      .loginAs(admin)
    response.assertStatus(200)
    const table = response.inertiaProps.table as SummaryTable

    assert.equal(summary(table, 'price', 'sum'), expectedSum)
    assert.equal(summary(table, 'price', 'avg'), expectedAvg)
    assert.equal(summary(table, 'title', 'count'), matched.length)
    assert.equal(table.rows.length, matched.length)
  })

  test('summaries change when the status filter changes', async ({ client, assert }) => {
    const admin = await createAdmin()
    const fixtures = [
      { title: 'Published', status: 'published' as const, price: '10.00' },
      { title: 'Draft', status: 'draft' as const, price: '40.00' },
    ]
    await Post.createMany(
      fixtures.map((row) => ({
        ...row,
        body: null,
        publishedAt: null,
        visibility: 'public' as const,
      }))
    )

    async function total(status: string) {
      const response = await client
        .get('/admin/posts')
        .qs({ filter: { status, visibility: '' } })
        .withInertia()
        .loginAs(admin)
      response.assertStatus(200)
      return summary(response.inertiaProps.table as SummaryTable, 'price', 'sum')
    }

    const published = fixtures
      .filter((row) => row.status === 'published')
      .reduce((totalPrice, row) => totalPrice + Number(row.price), 0)
    const draft = fixtures
      .filter((row) => row.status === 'draft')
      .reduce((totalPrice, row) => totalPrice + Number(row.price), 0)

    assert.equal(await total('published'), published)
    assert.equal(await total('draft'), draft)
    assert.notEqual(published, draft)
  })

  test('an empty set gives null for sum and avg, and 0 for count', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Post.create({
      title: 'Kept',
      body: null,
      status: 'published',
      publishedAt: null,
      visibility: 'public',
      price: '10.00',
    })

    const response = await client
      .get('/admin/posts')
      .qs({ q: 'no-such-title', filter: { visibility: '' } })
      .withInertia()
      .loginAs(admin)
    response.assertStatus(200)
    const table = response.inertiaProps.table as SummaryTable
    assert.isNull(summary(table, 'price', 'sum'))
    assert.isNull(summary(table, 'price', 'avg'))
    assert.equal(summary(table, 'title', 'count'), 0)
    assert.equal(table.rows.length, 0)
  })

  test('list, total, and aggregate stay the same query count for 1 row and 25', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const payload = (index: number) => ({
      title: `Post ${index}`,
      body: null,
      status: 'published' as const,
      publishedAt: null,
      visibility: 'public' as const,
      price: '1.00',
    })
    await Post.create(payload(1))

    async function countQueries(expectedRows: number, extra: Record<string, string> = {}) {
      const sql: string[] = []
      const knex = db.connection().getReadClient()
      const onQuery = (query: { sql: string }) => {
        sql.push(query.sql)
      }
      knex.on('query', onQuery)
      try {
        const response = await client
          .get('/admin/posts')
          .qs({ perPage: 25, ...extra })
          .withInertia()
          .loginAs(admin)
        response.assertStatus(200)
        const table = response.inertiaProps.table as { rows: unknown[] }
        assert.equal(table.rows.length, expectedRows)
      } finally {
        knex.removeListener('query', onQuery)
      }
      return sql.length
    }

    // Warm the route so the measured counts are the page itself.
    await countQueries(1)
    const oneRow = await countQueries(1)
    const oneGrouped = await countQueries(1, { group: 'status' })
    await Post.createMany(Array.from({ length: 24 }, (_, index) => payload(index + 2)))
    const manyRows = await countQueries(25)
    const manyGrouped = await countQueries(25, { group: 'status' })
    assert.isAbove(oneRow, 0)
    assert.equal(manyRows, oneRow)
    assert.equal(oneGrouped, oneRow)
    assert.equal(manyGrouped, oneRow)
  })

  test('an author group adds one preload query for 1 row and for 25', async ({ client, assert }) => {
    const admin = await createAdmin()
    const payload = (index: number) => ({
      title: `Post ${index}`,
      body: null,
      status: 'published' as const,
      publishedAt: null,
      visibility: 'public' as const,
      price: '1.00',
      authorId: admin.id,
    })
    await Post.create(payload(1))

    async function countQueries(expectedRows: number, extra: Record<string, string> = {}) {
      const sql: string[] = []
      const knex = db.connection().getReadClient()
      const onQuery = (query: { sql: string }) => {
        sql.push(query.sql)
      }
      knex.on('query', onQuery)
      try {
        const response = await client
          .get('/admin/posts')
          .qs({ perPage: 25, ...extra })
          .withInertia()
          .loginAs(admin)
        response.assertStatus(200)
        const table = response.inertiaProps.table as { rows: unknown[] }
        assert.equal(table.rows.length, expectedRows)
      } finally {
        knex.removeListener('query', onQuery)
      }
      return sql.length
    }

    await countQueries(1)
    const oneRow = await countQueries(1)
    const oneGrouped = await countQueries(1, { group: 'authorId' })
    await Post.createMany(Array.from({ length: 24 }, (_, index) => payload(index + 2)))
    const manyGrouped = await countQueries(25, { group: 'authorId' })
    assert.equal(oneGrouped, oneRow + 1)
    assert.equal(manyGrouped, oneGrouped)
  })

  test('a price sum of 12.50 and 0.25 is the number 12.75', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Post.createMany([
      {
        title: 'Priced',
        body: null,
        status: 'draft',
        publishedAt: null,
        visibility: 'public',
        price: '12.50',
      },
      {
        title: 'Cheap',
        body: null,
        status: 'draft',
        publishedAt: null,
        visibility: 'public',
        price: '0.25',
      },
    ])

    const response = await client.get('/admin/posts').withInertia().loginAs(admin)
    response.assertStatus(200)
    const table = response.inertiaProps.table as SummaryTable
    assert.strictEqual(summary(table, 'price', 'sum'), 12.75)
    assert.strictEqual(summary(table, 'title', 'count'), 2)

    // SQLite returns a number here. Postgres returns a numeric string, and
    // the summary above is only meaningful if readAggregate coerced that string.
    if (db.connection().dialect.name === 'postgres') {
      const row = await Post.query().sum('price', 't').firstOrFail()
      assert.equal(typeof row.$extras.t, 'string')
    }
  })

  test('an ApiSource resource has no summary row and no error', async ({ client, assert }) => {
    const admin = await createAdmin()
    const response = await client.get('/admin/products').withInertia().loginAs(admin)
    response.assertStatus(200)
    const table = response.inertiaProps.table as SummaryTable
    assert.notProperty(table, 'summaries')
    assertRowsInclude(response.inertiaProps.table, [{ name: 'Keyboard', price: '1234.50', stock: 1234 }])
  })
})
