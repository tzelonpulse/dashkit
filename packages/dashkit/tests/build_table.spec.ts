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
      filterIndicators: [],
      meta: {
        idKey: 'id',
        urls: { index: '/admin/posts', create: '/admin/posts/create' },
        prefix: '/admin',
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

  test('emits kind and format, and rewrites only image column keys', async ({ assert }) => {
    interface Row {
      id: number
      title: string
      status: string
      featured: number
      price: string
      stock: string
      visibility: string
      coverImage: string | null
      notes: string
    }

    const rows: Row[] = [
      {
        id: 1,
        title: 'Hello',
        status: 'published',
        featured: 1,
        price: '1234.50',
        stock: '8',
        visibility: 'public',
        coverImage: 'posts/pixel.png',
        notes: 'posts/not-an-image.png',
      },
      {
        id: 2,
        title: 'Remote',
        status: 'draft',
        featured: 0,
        price: '10',
        stock: '0',
        visibility: 'private',
        coverImage: 'https://cdn.example.com/a.png',
        notes: 'kept',
      },
      {
        id: 3,
        title: 'Temp',
        status: 'draft',
        featured: 0,
        price: '10',
        stock: '0',
        visibility: 'members',
        coverImage: 'upl_temp',
        notes: 'kept',
      },
      {
        id: 4,
        title: 'Root',
        status: 'draft',
        featured: 0,
        price: '10',
        stock: '0',
        visibility: 'public',
        coverImage: '/covers/a.png',
        notes: 'kept',
      },
      {
        id: 5,
        title: 'Empty',
        status: 'draft',
        featured: 0,
        price: '10',
        stock: '0',
        visibility: 'public',
        coverImage: null,
        notes: 'kept',
      },
    ]

    const source: DataSource<Row> = {
      async list(params) {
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

    const resource = defineResource<Row>({
      name: 'posts',
      source,
      transformer: (row) => ({
        title: row.title,
        status: row.status,
        featured: row.featured,
        price: row.price,
        stock: row.stock,
        visibility: row.visibility,
        coverImage: row.coverImage,
        notes: row.notes,
      }),
      validator: vine.compile(vine.object({})),
      form: () => [],
      table: () => [
        column('title').sortable(),
        column('status').badge({ colors: { draft: 'gray', published: 'success' } }),
        column('featured').boolean(),
        column('price').money('USD'),
        column('stock').number({ decimals: 0 }),
        column('visibility').icon({
          map: { public: 'globe', members: 'users', private: 'lock' },
          colors: { public: 'success', private: 'danger' },
        }),
        column('coverImage').label('Cover').image({ size: 40, rounded: true }),
        column('notes'),
        column('createdAt').label('Created').dateTime(),
      ],
    })

    const table = await buildTable(resource, { page: 1, perPage: 15, prefix: '/admin/' })

    assert.deepEqual(
      table.columns.map((col) => ({ key: col.key, kind: col.kind, format: 'format' in col ? col.format : undefined })),
      [
        { key: 'title', kind: 'text', format: undefined },
        {
          key: 'status',
          kind: 'badge',
          format: { colors: { draft: 'gray', published: 'success' } },
        },
        { key: 'featured', kind: 'boolean', format: undefined },
        { key: 'price', kind: 'money', format: { currency: 'USD' } },
        { key: 'stock', kind: 'number', format: { decimals: 0 } },
        {
          key: 'visibility',
          kind: 'icon',
          format: {
            map: { public: 'globe', members: 'users', private: 'lock' },
            colors: { public: 'success', private: 'danger' },
          },
        },
        { key: 'coverImage', kind: 'image', format: { size: 40, rounded: true } },
        { key: 'notes', kind: 'text', format: undefined },
        { key: 'createdAt', kind: 'datetime', format: undefined },
      ]
    )

    // text/badge/datetime omit format entirely — same shape as before
    assert.notProperty(table.columns[0], 'format')
    assert.notProperty(table.columns[2], 'format')
    assert.notProperty(table.columns[8], 'format')

    const byTitle = Object.fromEntries(table.rows.map((row) => [row.values.title, row.values]))
    assert.equal(byTitle.Hello.coverImage, '/admin/files/posts/pixel.png')
    assert.equal(byTitle.Hello.notes, 'posts/not-an-image.png')
    assert.equal(byTitle.Hello.price, '1234.50')
    assert.equal(byTitle.Remote.coverImage, 'https://cdn.example.com/a.png')
    assert.equal(byTitle.Temp.coverImage, null)
    assert.equal(byTitle.Root.coverImage, '/covers/a.png')
    assert.equal(byTitle.Empty.coverImage, null)

    const plainImage = defineResource<Row>({
      name: 'posts',
      source,
      transformer: (row) => ({ coverImage: row.coverImage }),
      validator: vine.compile(vine.object({})),
      form: () => [],
      table: () => [column('coverImage').image()],
    })
    const defaults = await buildTable(plainImage, { page: 1, perPage: 15, prefix: '/admin' })
    assert.deepEqual(defaults.columns[0], {
      key: 'coverImage',
      label: 'Cover image',
      sortable: false,
      kind: 'image',
      format: { size: 40, rounded: false },
    })
  })

  test('echoes page-size options only when declared and resolves the raw value', async ({
    assert,
  }) => {
    const { source, calls } = makeStubSource()
    const declared = defineResource<PostRow>({
      name: 'posts',
      source,
      perPageOptions: [10, 25],
      transformer: (post) => ({ title: post.title, status: post.status, createdAt: post.createdAt }),
      validator: vine.compile(vine.object({})),
      form: () => [],
      table: () => [column('title')],
    })

    const table = await buildTable(declared, { page: 1, perPage: 10, rawPerPage: '7', prefix: '/admin' })
    assert.equal(calls.at(-1)?.perPage, 10)
    assert.deepEqual(table.pagination, {
      page: 1,
      perPage: 10,
      total: 27,
      lastPage: 3,
      options: [10, 25],
      defaultPerPage: 10,
    })

    const legacy = await buildTable(makePostResource(source), {
      page: 1,
      perPage: 15,
      rawPerPage: '-5',
      prefix: '/admin',
    })
    assert.equal(calls.at(-1)?.perPage, 15)
    assert.equal(legacy.pagination.perPage, 15)
    assert.notProperty(legacy.pagination, 'options')
    assert.notProperty(legacy.pagination, 'defaultPerPage')
  })

  test('echoes defaultPerPage when it is declared without options', async ({ assert }) => {
    const { source, calls } = makeStubSource()
    const declared = defineResource<PostRow>({
      name: 'posts',
      source,
      defaultPerPage: 25,
      transformer: (post) => ({ title: post.title, status: post.status, createdAt: post.createdAt }),
      validator: vine.compile(vine.object({})),
      form: () => [],
      table: () => [column('title')],
    })

    const table = await buildTable(declared, { page: 1, perPage: 15, rawPerPage: '-5', prefix: '/admin' })
    assert.equal(calls.at(-1)?.perPage, 25)
    assert.equal(table.pagination.perPage, 25)
    assert.equal(table.pagination.defaultPerPage, 25)
    assert.notProperty(table.pagination, 'options')

    const kept = await buildTable(declared, { page: 1, perPage: 15, prefix: '/admin' })
    assert.equal(kept.pagination.perPage, 15)
    assert.equal(kept.pagination.defaultPerPage, 25)
  })
})
