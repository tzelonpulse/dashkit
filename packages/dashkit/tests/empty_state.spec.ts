import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import {
  buildTable,
  column,
  defineResource,
  indicator,
  type DataSource,
  type ListParams,
} from '../src/index.ts'

interface Row {
  id: number
  title: string
}

function sourceReturning(total: number, rows: Row[] = []): DataSource<Row> {
  return {
    async list(params: ListParams) {
      return { rows, total, page: params.page, perPage: params.perPage }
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
}

function makeResource(
  source: DataSource<Row>,
  extras: {
    name?: string
    nav?: { label?: string }
    emptyState?: { heading?: string; description?: string; icon?: 'file-text' }
    filters?: Parameters<typeof defineResource>[0]['filters']
  } = {}
) {
  return defineResource({
    name: extras.name ?? 'posts',
    nav: extras.nav,
    source,
    transformer: (row) => ({ title: row.title }),
    validator: vine.compile(vine.object({})),
    form: () => [],
    table: () => [column('title')],
    emptyState: extras.emptyState,
    filters: extras.filters,
  })
}

const none = sourceReturning(0)

test.group('table empty state', () => {
  test('AC1: zero total and no active filters emit the configured empty state', async ({
    assert,
  }) => {
    const table = await buildTable(
      makeResource(none, {
        emptyState: {
          heading: 'No posts yet',
          description: 'Write your first post to get started.',
          icon: 'file-text',
        },
      }),
      { page: 1, perPage: 15, prefix: '/admin' }
    )

    assert.equal(table.pagination.total, 0)
    assert.deepEqual(table.meta.emptyState, {
      variant: 'empty',
      heading: 'No posts yet',
      description: 'Write your first post to get started.',
      icon: 'file-text',
    })
  })

  test('AC2: a read-only table still emits the empty state and forces create off', async ({
    assert,
  }) => {
    const table = await buildTable(makeResource(none), {
      page: 1,
      perPage: 15,
      prefix: '/admin',
      readOnly: true,
    })

    assert.isFalse(table.meta.abilities.create)
    assert.equal(table.meta.emptyState?.variant, 'empty')
  })

  test('AC4: a multi-word name uses the humanized nav label, lowercased', async ({ assert }) => {
    const table = await buildTable(makeResource(none, { name: 'blog_posts' }), {
      page: 1,
      perPage: 15,
      prefix: '/admin',
    })

    assert.deepEqual(table.meta.emptyState, { variant: 'empty', heading: 'No blog posts' })
  })

  test('a nav label is the lowercased plural label', async ({ assert }) => {
    const table = await buildTable(
      makeResource(none, { name: 'blog_posts', nav: { label: 'Stories' } }),
      { page: 1, perPage: 15, prefix: '/admin' }
    )

    assert.deepEqual(table.meta.emptyState, { variant: 'empty', heading: 'No stories' })
  })

  test('AC5: an unknown emptyState icon throws the same Lucide wording as column().icon()', ({
    assert,
  }) => {
    assert.throws(
      () =>
        makeResource(none, {
          emptyState: { icon: 'not-an-icon' as 'file-text' },
        }),
      /defineResource\("posts"\)\.emptyState has an unknown icon "not-an-icon"\. Use a Lucide icon name such as "globe"\./
    )
    assert.throws(
      () => column('visibility').icon({ map: { public: 'not-an-icon' as 'file-text' } }),
      /column\("visibility"\)\.icon\(\) has an unknown icon "not-an-icon" for value "public"\. Use a Lucide icon name such as "globe"\./
    )
  })

  test('an empty heading throws at defineResource', ({ assert }) => {
    assert.throws(
      () => makeResource(none, { emptyState: { heading: '' } }),
      /defineResource\("posts"\): emptyState\.heading cannot be empty\./
    )
  })

  test('an empty description throws at defineResource', ({ assert }) => {
    assert.throws(
      () => makeResource(none, { emptyState: { description: '   ' } }),
      /defineResource\("posts"\): emptyState\.description cannot be empty\./
    )
  })

  test('search only is the filtered variant and says match your search', async ({ assert }) => {
    const table = await buildTable(makeResource(none), {
      page: 1,
      perPage: 15,
      prefix: '/admin',
      search: 'missing',
    })

    assert.deepEqual(table.filterIndicators, [])
    assert.deepEqual(table.meta.emptyState, {
      variant: 'filtered',
      heading: 'No posts match your search',
    })
  })

  test('a removable default filter is the filtered variant', async ({ assert }) => {
    const table = await buildTable(
      makeResource(none, {
        filters: (filter) => [
          filter
            .select('visibility')
            .options([{ value: 'public', label: 'Public' }])
            .default('public'),
        ],
      }),
      { page: 1, perPage: 15, prefix: '/admin' }
    )

    assert.deepEqual(table.filterIndicators, [
      { filter: 'visibility', label: 'Visibility: Public', removable: true },
    ])
    assert.deepEqual(table.meta.emptyState, {
      variant: 'filtered',
      heading: 'No posts match your filters',
    })
  })

  test('a non-removable chip alone stays the empty variant', async ({ assert }) => {
    const table = await buildTable(
      makeResource(none, {
        filters: (filter) => [
          filter
            .select('scope')
            .options([{ value: 'all', label: 'All' }])
            .default('all')
            .indicateUsing(() => indicator('All posts').removable(false)),
        ],
      }),
      { page: 1, perPage: 15, prefix: '/admin' }
    )

    assert.deepEqual(table.filterIndicators, [
      { filter: 'scope', label: 'All posts', removable: false },
    ])
    assert.deepEqual(table.meta.emptyState, { variant: 'empty', heading: 'No posts' })
  })

  test('no filters and no search is the empty variant', async ({ assert }) => {
    const table = await buildTable(makeResource(none), {
      page: 1,
      perPage: 15,
      prefix: '/admin',
    })

    assert.isNull(table.search)
    assert.deepEqual(table.filterIndicators, [])
    assert.deepEqual(table.meta.emptyState, { variant: 'empty', heading: 'No posts' })
  })

  test('search with only a non-removable chip says match your search', async ({ assert }) => {
    const table = await buildTable(
      makeResource(none, {
        filters: (filter) => [
          filter
            .select('scope')
            .options([{ value: 'all', label: 'All' }])
            .default('all')
            .indicateUsing(() => indicator('All posts').removable(false)),
        ],
      }),
      { page: 1, perPage: 15, prefix: '/admin', search: 'missing' }
    )

    assert.isFalse(table.filterIndicators.some((chip) => chip.removable))
    assert.deepEqual(table.meta.emptyState, {
      variant: 'filtered',
      heading: 'No posts match your search',
    })
  })

  test('configured copy replaces the empty variant only', async ({ assert }) => {
    const resource = makeResource(none, {
      emptyState: {
        heading: 'No posts yet',
        description: 'Write your first post to get started.',
        icon: 'file-text',
      },
    })

    const filtered = await buildTable(resource, {
      page: 1,
      perPage: 15,
      prefix: '/admin',
      search: 'missing',
    })

    assert.deepEqual(filtered.meta.emptyState, {
      variant: 'filtered',
      heading: 'No posts match your search',
    })
  })

  test('an empty page with total above zero omits emptyState', async ({ assert }) => {
    const table = await buildTable(makeResource(sourceReturning(3, [])), {
      page: 9,
      perPage: 15,
      prefix: '/admin',
    })

    assert.lengthOf(table.rows, 0)
    assert.equal(table.pagination.total, 3)
    assert.equal(table.pagination.page, 9)
    assert.notProperty(table.meta, 'emptyState')
  })

  test('emptyState is omitted when total is above zero', async ({ assert }) => {
    const table = await buildTable(
      makeResource(sourceReturning(1, [{ id: 1, title: 'First' }])),
      { page: 1, perPage: 15, prefix: '/admin' }
    )

    assert.lengthOf(table.rows, 1)
    assert.notProperty(table.meta, 'emptyState')
  })
})
