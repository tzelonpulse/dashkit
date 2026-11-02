import { test } from '@japa/runner'
import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import { canFor } from '../src/controllers/handler_context.ts'
import {
  action,
  buildTable,
  column,
  defineResource,
  type AuthorizeHook,
  type DataSource,
  type ListParams,
} from '../src/index.ts'
import type { ActionDef } from '../src/actions.ts'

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

function makePostResource(
  source: DataSource<PostRow>,
  extras?: { authorize?: AuthorizeHook; actions?: () => ActionDef<PostRow>[] }
) {
  return defineResource<PostRow>({
    name: 'posts',
    source,
    authorize: extras?.authorize,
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
    actions: extras?.actions,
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
          abilities: { view: true, update: true, delete: true },
          actions: [],
        },
        {
          id: 2,
          values: { title: 'Second', status: 'published', createdAt: '2026-02-01T10:00:00.000Z' },
          abilities: { view: true, update: true, delete: true },
          actions: [],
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

  test('delete is per record, and a missing hook allows every row action', async ({ assert }) => {
    const { source } = makeStubSource()
    const gatedResource = makePostResource(source, {
      authorize: ({ ability, record }) => {
        if (ability === 'delete') return (record as PostRow).status === 'draft'
        return true
      },
      actions: () => [
        action<PostRow>('delete')
          .confirm({ heading: 'Delete?' })
          .run(async () => ({})),
      ],
    })
    const http = {} as HttpContext
    const gated = await buildTable(gatedResource, {
      page: 1,
      perPage: 10,
      prefix: '/admin',
      can: canFor(gatedResource, http),
      http,
    })

    const draft = gated.rows.find((row) => row.id === 1)!
    const published = gated.rows.find((row) => row.id === 2)!
    assert.deepEqual(draft.abilities, { view: true, update: true, delete: true })
    assert.deepEqual(draft.actions, ['delete'])
    assert.deepEqual(published.abilities, { view: true, update: true, delete: false })
    assert.deepEqual(published.actions, [])
    assert.notProperty(draft.values, 'abilities')
    assert.notProperty(draft.values, 'actions')

    const open = await buildTable(
      makePostResource(source, {
        actions: () => [
          action<PostRow>('publish')
            .confirm({ heading: 'Publish?' })
            .run(async () => ({})),
        ],
      }),
      { page: 1, perPage: 10, prefix: '/admin' }
    )
    assert.deepEqual(
      open.rows.map((row) => row.abilities),
      [
        { view: true, update: true, delete: true },
        { view: true, update: true, delete: true },
      ]
    )
    assert.deepEqual(
      open.rows.map((row) => row.actions),
      [['publish'], ['publish']]
    )
  })

  test('a row action with .ability() is filtered on that ability, not its name', async ({
    assert,
  }) => {
    const { source } = makeStubSource()
    const resource = makePostResource(source, {
      authorize: ({ ability, record }) => {
        // the action is named "publish"; only "update" distinguishes the rows
        if (ability === 'publish') return false
        if (ability === 'update') return (record as PostRow | undefined)?.status === 'draft'
        return true
      },
      actions: () => [
        action<PostRow>('publish')
          .ability('update')
          .confirm({ heading: 'Publish?' })
          .run(async () => ({})),
      ],
    })
    const http = {} as HttpContext
    const table = await buildTable(resource, {
      page: 1,
      perPage: 10,
      prefix: '/admin',
      can: canFor(resource, http),
      http,
    })

    assert.deepEqual(table.rows.find((row) => row.id === 1)!.actions, ['publish'])
    assert.deepEqual(table.rows.find((row) => row.id === 2)!.actions, [])
  })

  test('readOnly still asks can(view) and forces update, delete, and actions off', async ({
    assert,
  }) => {
    const { source } = makeStubSource()
    const resource = makePostResource(source, {
      actions: () => [
        action<PostRow>('delete')
          .confirm({ heading: 'Delete?' })
          .run(async () => ({})),
      ],
    })

    const allowed = await buildTable(resource, {
      page: 1,
      perPage: 10,
      prefix: '/admin',
      readOnly: true,
      can: async () => true,
    })
    assert.deepEqual(allowed.meta.abilities, { create: false, update: false, delete: false })
    assert.deepEqual(allowed.meta.actions, [])
    for (const row of allowed.rows) {
      assert.deepEqual(row.abilities, { view: true, update: false, delete: false })
      assert.deepEqual(row.actions, [])
    }

    const asked: string[] = []
    const denied = await buildTable(resource, {
      page: 1,
      perPage: 10,
      prefix: '/admin',
      readOnly: true,
      can: async (ability) => {
        asked.push(ability)
        return false
      },
    })
    for (const row of denied.rows) {
      assert.deepEqual(row.abilities, { view: false, update: false, delete: false })
      assert.deepEqual(row.actions, [])
    }
    assert.deepEqual(asked, ['view', 'view'])
  })
})
