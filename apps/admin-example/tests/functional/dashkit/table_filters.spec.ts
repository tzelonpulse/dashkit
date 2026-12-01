import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import { LucidSource, column, defineResource } from '@tzelonpulse/dashkit'
import dashkit from '@tzelonpulse/dashkit/services/main'
import Comment from '#models/comment'
import Post from '#models/post'
import User from '#models/user'
import { useTimeZone } from '#tests/helpers/timezone'

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

function containsFunction(value: unknown): boolean {
  if (typeof value === 'function') return true
  if (!value || typeof value !== 'object') return false
  return Object.values(value as Record<string, unknown>).some(containsFunction)
}

test.group('Dashkit table filters', (group) => {
  group.setup(async () => {
    await testUtils.db().migrate()
    dashkit.register([
      defineResource({
        name: 'instantPosts',
        nav: { hidden: true },
        source: new LucidSource(Post),
        transformer: (post) => ({ title: post.title }),
        validator: vine.object({}),
        form: () => [],
        table: () => [column('title')],
        filters: (tableFilter) => [
          tableFilter
            .dateRange('publishedAt', { column: 'published_at', time: true })
            .label('Published'),
        ],
      }),
    ])
  })
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('filter narrows the table and is echoed back', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Post.createMany([
      { title: 'Draft one', body: null, status: 'draft', publishedAt: null },
      { title: 'Draft two', body: null, status: 'draft', publishedAt: null },
      { title: 'Published one', body: null, status: 'published', publishedAt: null },
    ])

    const response = await client
      .get('/admin/posts')
      .qs({ filter: { status: 'draft' } })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as any
    assert.equal(table.pagination.total, 2)
    assert.deepEqual(table.filters.status, ['draft'])
    assert.equal(table.filters.visibility, 'public')
    const status = table.meta.filters.find((spec: { key: string }) => spec.key === 'status')
    assert.deepEqual(status, {
      key: 'status',
      label: 'Status',
      type: 'select',
      multiple: true,
      options: [
        { value: 'draft', label: 'Draft' },
        { value: 'published', label: 'Published' },
      ],
    })
  })

  test('filter indicators are plain data and keep the existing chip labels', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    await Post.createMany([
      { title: 'Draft one', body: null, status: 'draft', publishedAt: null },
      { title: 'Published one', body: null, status: 'published', publishedAt: null },
    ])

    const response = await client
      .get('/admin/posts')
      .qs({ filter: { status: ['draft', 'published'], featured: 'true' } })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as {
      filterIndicators: Array<Record<string, unknown>>
    }
    assert.deepEqual(table.filterIndicators, [
      { filter: 'status', label: 'Status: Draft, Published', removable: true },
      { filter: 'featured', label: 'Pinned', removable: true },
      { filter: 'visibility', label: 'Visibility: Public', removable: true },
      { filter: 'scope', label: 'All posts', removable: false },
    ])
    assert.isFalse(containsFunction(response.inertiaProps))
    for (const chip of table.filterIndicators) {
      assert.deepEqual(Object.keys(chip).sort(), ['filter', 'label', 'removable'])
    }
  })

  test('a ternary indicator replaces the generated chip label', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Post.create({
      title: 'Featured news',
      body: null,
      status: 'published',
      publishedAt: null,
      visibility: 'public',
      featured: true,
    })

    const response = await client
      .get('/admin/posts')
      .qs({ filter: { featured: 'true' } })
      .withInertia()
      .loginAs(admin)
    const table = response.inertiaProps.table as {
      filterIndicators: Array<{ filter: string; label: string; removable: boolean }>
    }
    const chip = table.filterIndicators.find((item) => item.filter === 'featured')
    assert.deepEqual(chip, { filter: 'featured', label: 'Pinned', removable: true })
  })

  test('undefined filter keys are dropped, not forwarded to the source', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    await Post.create({ title: 'One', body: null, status: 'draft', publishedAt: null })

    const response = await client
      .get('/admin/posts')
      .qs({ filter: { status: 'draft', sneaky: 'x' } })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as any
    assert.deepEqual(table.filters.status, ['draft'])
    assert.isUndefined(table.filters.sneaky)
    assert.equal(table.pagination.total, 1)
  })

  test('filters combine with search', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Post.createMany([
      { title: 'Alpha draft', body: null, status: 'draft', publishedAt: null },
      { title: 'Alpha published', body: null, status: 'published', publishedAt: null },
      { title: 'Beta draft', body: null, status: 'draft', publishedAt: null },
    ])

    const response = await client
      .get('/admin/posts')
      .qs({ q: 'alpha', filter: { status: 'draft' } })
      .withInertia()
      .loginAs(admin)

    const table = response.inertiaProps.table as any
    assert.equal(table.pagination.total, 1)
    assert.equal(table.rows[0].values.title, 'Alpha draft')
  })

  test('ternary, multi-select, custom query, and default filters', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Post.createMany([
      {
        title: 'Featured news',
        body: null,
        status: 'published',
        publishedAt: null,
        featured: true,
        visibility: 'public',
        tags: ['news'],
      },
      {
        title: 'Plain tips',
        body: null,
        status: 'draft',
        publishedAt: null,
        featured: false,
        visibility: 'public',
        tags: ['tips'],
      },
      {
        title: 'Private note',
        body: null,
        status: 'draft',
        publishedAt: null,
        featured: false,
        visibility: 'private',
        tags: ['news'],
      },
    ])

    const featured = await client
      .get('/admin/posts')
      .qs({ filter: { featured: 'true' } })
      .withInertia()
      .loginAs(admin)
    const featuredTable = featured.inertiaProps.table as any
    assert.equal(featuredTable.filters.featured, true)
    assert.equal(featuredTable.pagination.total, 1)
    assert.equal(featuredTable.rows[0].values.title, 'Featured news')

    const notFeatured = await client
      .get('/admin/posts')
      .qs({ filter: { featured: 'false' } })
      .withInertia()
      .loginAs(admin)
    const notFeaturedTable = notFeatured.inertiaProps.table as any
    assert.equal(notFeaturedTable.filters.featured, false)
    assert.deepEqual(
      notFeaturedTable.rows.map((row: { values: { title: string } }) => row.values.title).sort(),
      ['Plain tips']
    )

    const ignored = await client
      .get('/admin/posts')
      .qs({ filter: { featured: 'maybe' } })
      .withInertia()
      .loginAs(admin)
    const ignoredTable = ignored.inertiaProps.table as any
    assert.notProperty(ignoredTable.filters, 'featured')
    assert.equal(ignoredTable.filters.visibility, 'public')
    assert.equal(ignoredTable.pagination.total, 2)

    const either = await client
      .get('/admin/posts')
      .qs({ filter: { status: ['draft', 'published'] } })
      .withInertia()
      .loginAs(admin)
    const eitherTable = either.inertiaProps.table as any
    assert.deepEqual(eitherTable.filters.status, ['draft', 'published'])
    assert.equal(eitherTable.pagination.total, 2)

    const tagged = await client
      .get('/admin/posts')
      .qs({ filter: { tag: 'news' } })
      .withInertia()
      .loginAs(admin)
    const taggedTable = tagged.inertiaProps.table as any
    assert.equal(taggedTable.filters.tag, 'news')
    assert.deepEqual(
      taggedTable.rows.map((row: { values: { title: string } }) => row.values.title),
      ['Featured news']
    )

    const firstLoad = await client.get('/admin/posts').withInertia().loginAs(admin)
    const firstTable = firstLoad.inertiaProps.table as any
    assert.equal(firstTable.filters.visibility, 'public')
    const visibility = firstTable.meta.filters.find(
      (spec: { key: string }) => spec.key === 'visibility'
    )
    assert.equal(visibility.default, 'public')
    assert.equal(visibility.multiple, false)
    assert.equal(firstTable.pagination.total, 2)

    const cleared = await client
      .get('/admin/posts')
      .qs({ filter: { visibility: '' } })
      .withInertia()
      .loginAs(admin)
    const clearedTable = cleared.inertiaProps.table as any
    assert.equal(clearedTable.filters.visibility, '')
    assert.equal(clearedTable.pagination.total, 3)
  })

  test('a relation multi-select stays inside the owner scope', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Owner',
      body: null,
      status: 'published',
      publishedAt: null,
    })
    const other = await Post.create({
      title: 'Other',
      body: null,
      status: 'draft',
      publishedAt: null,
    })
    await Comment.createMany([
      { authorName: 'A', body: 'On this post', status: 'pending', postId: post.id },
      { authorName: 'B', body: 'Also here', status: 'approved', postId: post.id },
      { authorName: 'C', body: 'Elsewhere', status: 'spam', postId: other.id },
      { authorName: 'D', body: 'Other pending', status: 'pending', postId: other.id },
    ])

    const response = await client
      .get(`/admin/posts/${post.id}/edit`)
      .qs({ relation: 'comments', rel: { filter: { status: ['pending', 'spam'] } } })
      .withInertia()
      .loginAs(admin)

    const relations = response.inertiaProps.relations as any
    assert.equal(relations.tabs[0].badge, 2)
    assert.deepEqual(relations.table.filters.status, ['pending', 'spam'])
    assert.deepEqual(
      relations.table.rows.map((row: { values: { body: string } }) => row.values.body),
      ['On this post']
    )
  })

  function postOn(title: string, publishedAt: DateTime | null) {
    return {
      title,
      body: null,
      status: 'draft' as const,
      publishedAt,
      visibility: 'public' as const,
    }
  }

  test('a date range with only from keeps that day and later', async ({ client, assert }) => {
    const admin = await createAdmin()
    const zone = 'Asia/Jerusalem'
    await Post.createMany([
      postOn('Before', DateTime.fromISO('2026-09-30T23:30:00', { zone })),
      postOn('Opening', DateTime.fromISO('2026-10-01T00:15:00', { zone })),
      postOn('Later', DateTime.fromISO('2026-10-20T12:00:00', { zone })),
    ])

    {
      using _tz = useTimeZone(zone)
      const response = await client
        .get('/admin/posts')
        .qs({ filter: { publishedAt: { from: '2026-10-01' } } })
        .withInertia()
        .loginAs(admin)
      const table = response.inertiaProps.table as any
      assert.deepEqual(
        table.rows.map((row: { values: { title: string } }) => row.values.title).sort(),
        ['Later', 'Opening']
      )
    }
  })

  test('a date range with only until includes 23:30 on that day', async ({ client, assert }) => {
    const admin = await createAdmin()
    const zone = 'Asia/Jerusalem'
    await Post.createMany([
      postOn('Evening', DateTime.fromISO('2026-10-15T23:30:00', { zone })),
      postOn('Next morning', DateTime.fromISO('2026-10-16T00:30:00', { zone })),
    ])

    {
      using _tz = useTimeZone(zone)
      const response = await client
        .get('/admin/posts')
        .qs({ filter: { publishedAt: { until: '2026-10-15' } } })
        .withInertia()
        .loginAs(admin)
      const table = response.inertiaProps.table as any
      assert.deepEqual(
        table.rows.map((row: { values: { title: string } }) => row.values.title),
        ['Evening']
      )
    }
  })

  test('a date range with both bounds includes 23:30 on the until day', async ({ client, assert }) => {
    const admin = await createAdmin()
    const zone = 'Asia/Jerusalem'
    await Post.createMany([
      postOn('Before', DateTime.fromISO('2026-09-30T23:30:00', { zone })),
      postOn('Opening', DateTime.fromISO('2026-10-01T00:15:00', { zone })),
      postOn('Evening', DateTime.fromISO('2026-10-15T23:30:00', { zone })),
      postOn('Next morning', DateTime.fromISO('2026-10-16T00:30:00', { zone })),
    ])

    {
      using _tz = useTimeZone(zone)
      const response = await client
        .get('/admin/posts')
        .qs({ filter: { publishedAt: { from: '2026-10-01', until: '2026-10-15' } } })
        .withInertia()
        .loginAs(admin)
      const table = response.inertiaProps.table as any
      assert.deepEqual(
        table.rows.map((row: { values: { title: string } }) => row.values.title).sort(),
        ['Evening', 'Opening']
      )
      assert.deepEqual(
        table.filterIndicators.filter((chip: { filter: string }) => chip.filter === 'publishedAt'),
        [
          {
            filter: 'publishedAt',
            label: 'Published from Oct 1, 2026',
            removeField: 'from',
            removable: true,
          },
          {
            filter: 'publishedAt',
            label: 'Published until Oct 15, 2026',
            removeField: 'until',
            removable: true,
          },
        ]
      )
    }
  })

  async function useNewYorkSession(): Promise<void> {
    if (db.connection().dialect.name !== 'postgres') return
    await db.rawQuery(`SET LOCAL TIME ZONE 'America/New_York'`)
  }

  function titles(table: { rows: Array<{ values: { title: string } }> }): string[] {
    return table.rows.map((row) => row.values.title).sort()
  }

  test('a from bound includes 00:30 in the app zone when the session zone differs', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    await Post.createMany([
      postOn('Outside', DateTime.fromISO('2026-09-30T23:30:00+03:00', { setZone: true })),
      postOn('Inside', DateTime.fromISO('2026-10-01T00:30:00+03:00', { setZone: true })),
    ])

    {
      using _tz = useTimeZone('Asia/Jerusalem')
      await useNewYorkSession()
      const response = await client
        .get('/admin/posts')
        .qs({ filter: { publishedAt: { from: '2026-10-01' } } })
        .withInertia()
        .loginAs(admin)
      const table = response.inertiaProps.table as any
      assert.deepEqual(titles(table), ['Inside'])
    }
  })

  test('an until bound excludes the next app-zone midnight when the session zone differs', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    await Post.createMany([
      postOn('Outside', DateTime.fromISO('2026-09-30T23:30:00+03:00', { setZone: true })),
      postOn('Inside', DateTime.fromISO('2026-10-01T00:30:00+03:00', { setZone: true })),
    ])

    {
      using _tz = useTimeZone('Asia/Jerusalem')
      await useNewYorkSession()
      const response = await client
        .get('/admin/posts')
        .qs({ filter: { publishedAt: { until: '2026-09-30' } } })
        .withInertia()
        .loginAs(admin)
      const table = response.inertiaProps.table as any
      assert.deepEqual(titles(table), ['Outside'])
    }
  })

  test('time mode compares the exact instant when the session zone differs', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    await Post.createMany([
      postOn('Outside', DateTime.fromISO('2026-09-30T23:30:00+03:00', { setZone: true })),
      postOn('Inside', DateTime.fromISO('2026-10-01T00:30:00+03:00', { setZone: true })),
    ])
    const instant = '2026-09-30T23:30:00+03:00'

    {
      using _tz = useTimeZone('Asia/Jerusalem')
      await useNewYorkSession()
      const response = await client
        .get('/admin/instantPosts')
        .qs({ filter: { publishedAt: { from: instant, until: instant } } })
        .withInertia()
        .loginAs(admin)
      const table = response.inertiaProps.table as any
      assert.deepEqual(table.filters.publishedAt, { from: instant, until: instant })
      assert.deepEqual(titles(table), ['Outside'])
    }
  })

  test('a date range does not add a query', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Post.create(postOn('Opening', DateTime.fromISO('2026-10-01T00:15:00', { zone: 'UTC' })))

    async function countQueries(run: () => Promise<void>) {
      const knex = db.connection().getReadClient()
      let count = 0
      const onQuery = () => {
        count += 1
      }
      knex.on('query', onQuery)
      try {
        await run()
      } finally {
        knex.off('query', onQuery)
      }
      return count
    }

    const plain = await countQueries(async () => {
      await client.get('/admin/posts').withInertia().loginAs(admin)
    })
    const ranged = await countQueries(async () => {
      await client
        .get('/admin/posts')
        .qs({ filter: { publishedAt: { from: '2026-10-01', until: '2026-10-15' } } })
        .withInertia()
        .loginAs(admin)
    })
    assert.equal(ranged, plain)
  })

  test('a price form filter keeps rows inside the number range', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Post.createMany([
      { title: 'Cheap', body: null, status: 'draft', publishedAt: null, visibility: 'public', price: '5' },
      { title: 'Mid', body: null, status: 'draft', publishedAt: null, visibility: 'public', price: '15' },
      { title: 'Dear', body: null, status: 'draft', publishedAt: null, visibility: 'public', price: '25' },
    ])

    const response = await client
      .get('/admin/posts')
      .qs({ filter: { price: { min: '10', max: '20' } } })
      .withInertia()
      .loginAs(admin)
    const table = response.inertiaProps.table as any
    assert.deepEqual(table.filters.price, { min: 10, max: 20 })
    assert.deepEqual(
      table.rows.map((row: { values: { title: string } }) => row.values.title),
      ['Mid']
    )
    assert.deepEqual(
      table.filterIndicators.filter((chip: { filter: string }) => chip.filter === 'price'),
      [
        { filter: 'price', label: 'Price ≥ 10', removeField: 'min', removable: true },
        { filter: 'price', label: 'Price ≤ 20', removeField: 'max', removable: true },
      ]
    )
    assert.isFalse(containsFunction(table.filterIndicators))
  })

  test('a checkbox filter runs its query only when checked', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Post.createMany([
      {
        title: 'Open post',
        body: null,
        status: 'draft',
        publishedAt: null,
        visibility: 'public',
        allowComments: true,
      },
      {
        title: 'Closed post',
        body: null,
        status: 'draft',
        publishedAt: null,
        visibility: 'public',
        allowComments: false,
      },
    ])

    const off = await client.get('/admin/posts').withInertia().loginAs(admin)
    const offTable = off.inertiaProps.table as any
    assert.deepEqual(
      offTable.rows.map((row: { values: { title: string } }) => row.values.title).sort(),
      ['Closed post', 'Open post']
    )
    assert.isFalse(
      offTable.filterIndicators.some((chip: { filter: string }) => chip.filter === 'allowComments')
    )

    const on = await client
      .get('/admin/posts')
      .qs({ filter: { allowComments: 'true' } })
      .withInertia()
      .loginAs(admin)
    const onTable = on.inertiaProps.table as any
    assert.equal(onTable.filters.allowComments, true)
    assert.deepEqual(
      onTable.rows.map((row: { values: { title: string } }) => row.values.title),
      ['Open post']
    )
    assert.deepEqual(
      onTable.filterIndicators.find((chip: { filter: string }) => chip.filter === 'allowComments'),
      { filter: 'allowComments', label: 'Comments open', removable: true }
    )
  })

  test('products ApiSource receives ternary and multi-select values', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const featured = await client
      .get('/admin/products')
      .qs({ filter: { featured: 'true' } })
      .withInertia()
      .loginAs(admin)
    const featuredTable = featured.inertiaProps.table as any
    assert.equal(featuredTable.filters.featured, true)
    assert.equal(featuredTable.pagination.total, 5)
    assert.isTrue(
      featuredTable.rows.every((row: { values: { featured: boolean } }) => row.values.featured)
    )
    assert.isTrue(
      featuredTable.rows.some((row: { values: { name: string } }) => row.values.name === 'Keyboard')
    )

    const standard = await client
      .get('/admin/products')
      .qs({ filter: { featured: 'false' } })
      .withInertia()
      .loginAs(admin)
    const standardTable = standard.inertiaProps.table as any
    assert.equal(standardTable.filters.featured, false)
    assert.equal(standardTable.pagination.total, 20)
    assert.isFalse(
      standardTable.rows.some((row: { values: { name: string } }) => row.values.name === 'Keyboard')
    )

    const ignored = await client
      .get('/admin/products')
      .qs({ filter: { featured: 'maybe' } })
      .withInertia()
      .loginAs(admin)
    const ignoredTable = ignored.inertiaProps.table as any
    assert.notProperty(ignoredTable.filters, 'featured')
    assert.equal(ignoredTable.pagination.total, 25)

    const categories = await client
      .get('/admin/products')
      .qs({ filter: { category: ['electronics', 'toys'] } })
      .withInertia()
      .loginAs(admin)
    const categoryTable = categories.inertiaProps.table as any
    assert.deepEqual(categoryTable.filters.category, ['electronics', 'toys'])
    assert.equal(categoryTable.pagination.total, 17)
    assert.isFalse(
      categoryTable.rows.some(
        (row: { values: { category: string } }) => row.values.category === 'kitchen'
      )
    )
  })

  test('products ApiSource applies a half-open createdAt range', async ({ client, assert }) => {
    const admin = await createAdmin()
    {
      using _tz = useTimeZone('Asia/Jerusalem')
      const response = await client
        .get('/admin/products')
        .qs({ perPage: 100, filter: { createdAt: { from: '2026-10-15', until: '2026-10-15' } } })
        .withInertia()
        .loginAs(admin)
      const table = response.inertiaProps.table as any
      assert.deepEqual(table.filters.createdAt, { from: '2026-10-15', until: '2026-10-15' })
      assert.deepEqual(
        table.rows.map((row: { values: { name: string } }) => row.values.name),
        ['Keyboard']
      )
    }
  })

  test('products ApiSource forwards each form field as key[field]', async ({ client, assert }) => {
    const admin = await createAdmin()
    const response = await client
      .get('/admin/products')
      .qs({ perPage: 100, filter: { price: { min: '1000', max: '2000' } } })
      .withInertia()
      .loginAs(admin)
    const table = response.inertiaProps.table as any
    assert.deepEqual(table.filters.price, { min: 1000, max: 2000 })
    assert.deepEqual(
      table.rows.map((row: { values: { name: string } }) => row.values.name),
      ['Keyboard']
    )
  })

  test('products ApiSource forwards a checkbox only when it is on', async ({ client, assert }) => {
    const admin = await createAdmin()

    const on = await client
      .get('/admin/products')
      .qs({ perPage: 100, filter: { inStock: 'true' } })
      .withInertia()
      .loginAs(admin)
    const onTable = on.inertiaProps.table as any
    assert.equal(onTable.filters.inStock, true)
    assert.equal(onTable.pagination.total, 24)
    assert.isFalse(onTable.rows.some((row: { values: { name: string } }) => row.values.name === 'Mouse'))
    assert.deepEqual(
      onTable.filterIndicators.find((chip: { filter: string }) => chip.filter === 'inStock'),
      { filter: 'inStock', label: 'In stock', removable: true }
    )

    const off = await client
      .get('/admin/products')
      .qs({ perPage: 100, filter: { inStock: 'false' } })
      .withInertia()
      .loginAs(admin)
    const offTable = off.inertiaProps.table as any
    assert.equal(offTable.filters.inStock, false)
    assert.equal(offTable.pagination.total, 25)
    assert.isTrue(offTable.rows.some((row: { values: { name: string } }) => row.values.name === 'Mouse'))
    assert.isFalse(
      offTable.filterIndicators.some((chip: { filter: string }) => chip.filter === 'inStock')
    )
  })
})
