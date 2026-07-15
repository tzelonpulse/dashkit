import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import {
  buildTable,
  column,
  defineResource,
  type DataSource,
  type ListParams,
} from '../src/index.ts'

interface PostRow {
  id: number
  title: string
  status: string
  createdAt: string
  secret: string
}

const rows: PostRow[] = [
  { id: 1, title: 'First', status: 'draft', createdAt: '2026-01-01T10:00:00.000Z', secret: 'x' },
  { id: 2, title: 'Second', status: 'published', createdAt: '2026-02-01T10:00:00.000Z', secret: 'y' },
]

function makeStubSource() {
  const calls: ListParams[] = []
  const source: DataSource<PostRow> = {
    async list(params) {
      calls.push(params)
      return { rows, total: 27, page: params.page, perPage: params.perPage }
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

function makePostResource(source: DataSource<PostRow>) {
  return defineResource<PostRow>({
    name: 'posts',
    source,
    transformer: (post) => ({
      title: post.title,
      status: post.status,
      createdAt: post.createdAt,
    }),
    validator: vine.compile(vine.object({})),
    form: () => [],
    table: () => [
      column('title').sortable(),
      column('status').badge(),
      column('createdAt').label('Created').dateTime().sortable(),
    ],
  })
}

test.group('buildTable', () => {
  test('builds the TableSchema: columns, serialized rows, pagination, urls', async ({
    assert,
  }) => {
    const { source, calls } = makeStubSource()

    const table = await buildTable(makePostResource(source), {
      page: 2,
      perPage: 10,
      sort: { key: 'title', dir: 'desc' },
      search: 'fir',
      prefix: '/admin',
    })

    assert.deepEqual(calls, [
      { page: 2, perPage: 10, sort: { key: 'title', dir: 'desc' }, search: 'fir' },
    ])

    assert.deepEqual(table, {
      resource: 'posts',
      columns: [
        { key: 'title', label: 'Title', sortable: true, kind: 'text' },
        { key: 'status', label: 'Status', sortable: false, kind: 'badge' },
        { key: 'createdAt', label: 'Created', sortable: true, kind: 'datetime' },
      ],
      rows: [
        {
          id: 1,
          values: { title: 'First', status: 'draft', createdAt: '2026-01-01T10:00:00.000Z' },
        },
        {
          id: 2,
          values: { title: 'Second', status: 'published', createdAt: '2026-02-01T10:00:00.000Z' },
        },
      ],
      pagination: { page: 2, perPage: 10, total: 27, lastPage: 3 },
      sort: { key: 'title', dir: 'desc' },
      search: 'fir',
      filters: {},
      meta: {
        idKey: 'id',
        urls: { index: '/admin/posts', create: '/admin/posts/create' },
        abilities: { create: true, update: true, delete: true },
        actions: [],
        bulkActions: [],
        filters: [],
      },
    })
  })

  test('ignores sort on a non-sortable or unknown column', async ({ assert }) => {
    const { source, calls } = makeStubSource()

    const table = await buildTable(makePostResource(source), {
      page: 1,
      perPage: 10,
      sort: { key: 'status', dir: 'asc' },
      prefix: '/admin',
    })

    assert.isNull(table.sort)
    assert.isUndefined(calls[0].sort)
  })
})
