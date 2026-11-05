import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { buildTable, column, defineResource, type DataSource, type ListParams } from '../src/index.ts'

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
})
