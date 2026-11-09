import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import {
  action,
  buildRelations,
  column,
  defineResource,
  filter,
  group,
  relation,
  type BuildRelationsOptions,
  type DataSource,
  type ListParams,
} from '../src/index.ts'

interface CommentRow {
  id: number
  postId: number
  body: string
  status: string
  avatar?: string | null
}

function commentSource(rows: CommentRow[]) {
  const calls: ListParams[] = []
  const source: DataSource<CommentRow> = {
    async list(params) {
      calls.push(params)
      const matched = rows.filter((row) => {
        if (params.filters?.postId !== undefined && row.postId !== params.filters.postId) return false
        if (params.filters?.status !== undefined && row.status !== params.filters.status) return false
        if (params.search && !row.body.includes(params.search)) return false
        return true
      })
      const start = (params.page - 1) * params.perPage
      return {
        rows: matched.slice(start, start + params.perPage),
        total: matched.length,
        page: params.page,
        perPage: params.perPage,
      }
    },
    async find(id) {
      return rows.find((row) => row.id === Number(id)) ?? null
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

test.group('buildRelations', () => {
  test('scopes the active child table, hides the foreign key, and badges every tab', async ({
    assert,
  }) => {
    const { source, calls } = commentSource([
      { id: 1, postId: 7, body: 'on this post', status: 'pending' },
      { id: 2, postId: 7, body: 'also here', status: 'approved' },
      { id: 3, postId: 9, body: 'elsewhere', status: 'pending' },
    ])

    const comments = defineResource<CommentRow>({
      name: 'comments',
      source,
      transformer: (row) => ({ body: row.body, status: row.status, postId: row.postId }),
      validator: vine.compile(vine.object({})),
      form: () => [],
      table: () => [column('body'), column('status').badge(), column('postId')],
      filters: () => [
        filter.select('status').options([
          { value: 'pending', label: 'Pending' },
          { value: 'approved', label: 'Approved' },
        ]),
      ],
    })

    const posts = defineResource({
      name: 'posts',
      source: comments.source as DataSource<any>,
      transformer: () => ({}),
      validator: vine.compile(vine.object({})),
      form: () => [],
      relations: () => [relation.hasMany('comments', 'postId').label('Comments')],
    })

    const schema = await buildRelations({
      definitions: posts.relations!(),
      resolve: (name) => (name === 'comments' ? comments : null),
      ownerId: 7,
      ownerBase: '/admin/posts/7',
      pageUrl: '/admin/posts/7/edit',
      prefix: '/admin',
      active: 'comments',
      query: { page: 1, perPage: 15, filters: { status: 'pending' } },
      readOnly: false,
      can: () => true,
    })

    assert.exists(schema)
    assert.equal(schema!.active, 'comments')
    assert.deepEqual(schema!.tabs, [{ name: 'comments', label: 'Comments', badge: 2 }])
    assert.deepEqual(
      schema!.table.columns.map((column) => column.key),
      ['body', 'status']
    )
    assert.deepEqual(
      schema!.table.rows.map((row) => row.id),
      [1]
    )
    assert.deepEqual(schema!.table.meta.urls, {
      index: '/admin/posts/7/relations/comments',
      create: '/admin/posts/7/relations/comments/create',
    })
    assert.deepEqual(schema!.table.meta.embed, {
      url: '/admin/posts/7/edit',
      query: 'rel',
      relation: 'comments',
    })
    assert.isTrue(schema!.table.meta.abilities.create)
    assert.isTrue(schema!.table.meta.abilities.update)

    const listCalls = calls.filter((call) => call.perPage === 15)
    assert.deepEqual(listCalls[0]?.filters, { status: 'pending', postId: 7 })
  })

  test('a view page is read-only and viewAny denial drops the manager', async ({ assert }) => {
    const { source } = commentSource([])
    const comments = defineResource<CommentRow>({
      name: 'comments',
      source,
      transformer: (row) => ({ body: row.body }),
      validator: vine.compile(vine.object({})),
      form: () => [],
      table: () => [column('body')],
    })

    const hidden = await buildRelations({
      definitions: [relation.hasMany('comments', 'postId')],
      resolve: () => comments,
      ownerId: 7,
      ownerBase: '/admin/posts/7',
      pageUrl: '/admin/posts/7',
      prefix: '/admin',
      active: null,
      query: { page: 1, perPage: 15 },
      readOnly: true,
      can: (_resource, ability) => ability !== 'viewAny',
    })
    assert.isUndefined(hidden)

    const visible = await buildRelations({
      definitions: [relation.hasMany('comments', 'postId')],
      resolve: () => comments,
      ownerId: 7,
      ownerBase: '/admin/posts/7',
      pageUrl: '/admin/posts/7',
      prefix: '/admin',
      active: null,
      query: { page: 1, perPage: 15 },
      readOnly: true,
      can: () => true,
    })
    assert.equal(visible!.tabs[0].badge, null)
    assert.isFalse(visible!.table.meta.abilities.create)
    assert.isFalse(visible!.table.meta.abilities.update)
    assert.lengthOf(visible!.table.meta.actions, 0)
    assert.lengthOf(visible!.table.meta.bulkActions, 0)
  })

  test('edit rows follow the child policy; a view page keeps only view', async ({ assert }) => {
    const { source } = commentSource([
      { id: 1, postId: 7, body: 'pending', status: 'pending' },
      { id: 2, postId: 7, body: 'approved', status: 'approved' },
    ])
    const comments = defineResource<CommentRow>({
      name: 'comments',
      source,
      authorize: ({ ability, record }) => {
        const status = (record as CommentRow | undefined)?.status
        if (ability === 'view' || ability === 'delete') return status !== 'approved'
        return true
      },
      transformer: (row) => ({ body: row.body, status: row.status }),
      validator: vine.compile(vine.object({})),
      form: () => [],
      table: () => [column('body')],
      actions: () => [
        action<CommentRow>('delete')
          .confirm({ heading: 'Delete?' })
          .run(async () => ({})),
        action<CommentRow>('purge')
          .ability('delete')
          .confirm({ heading: 'Purge?' })
          .run(async () => ({})),
      ],
    })

    const shared = {
      definitions: [relation.hasMany('comments', 'postId')],
      resolve: () => comments,
      ownerId: 7,
      ownerBase: '/admin/posts/7',
      prefix: '/admin',
      active: 'comments' as string | null,
      query: { page: 1, perPage: 15 },
      can: (async (resource, ability, record) => {
        if (!resource.authorize) return true
        const result = await resource.authorize({ http: {} as never, ability, record })
        return result === true || (typeof result === 'object' && result.allowed === true)
      }) satisfies BuildRelationsOptions['can'],
    }

    const edit = await buildRelations({
      ...shared,
      pageUrl: '/admin/posts/7/edit',
      readOnly: false,
    })
    const pending = edit!.table.rows.find((row) => row.id === 1)!
    const approved = edit!.table.rows.find((row) => row.id === 2)!
    assert.deepEqual(pending.abilities, { view: true, update: true, delete: true })
    assert.deepEqual(pending.actions, ['delete', 'purge'])
    assert.deepEqual(approved.abilities, { view: false, update: true, delete: false })
    assert.deepEqual(approved.actions, [])

    const view = await buildRelations({
      ...shared,
      pageUrl: '/admin/posts/7',
      readOnly: true,
    })
    const viewPending = view!.table.rows.find((row) => row.id === 1)!
    const viewApproved = view!.table.rows.find((row) => row.id === 2)!
    assert.deepEqual(viewPending.abilities, { view: true, update: false, delete: false })
    assert.deepEqual(viewPending.actions, [])
    assert.deepEqual(viewApproved.abilities, { view: false, update: false, delete: false })
    assert.deepEqual(viewApproved.actions, [])
  })

  test('relation tables rewrite image columns through the same buildTable', async ({ assert }) => {
    const { source } = commentSource([
      { id: 1, postId: 7, body: 'stored', status: 'pending', avatar: 'comments/a.png' },
      { id: 2, postId: 7, body: 'remote', status: 'pending', avatar: 'https://cdn.example.com/a.png' },
      { id: 3, postId: 7, body: 'none', status: 'pending', avatar: null },
    ])

    const comments = defineResource<CommentRow>({
      name: 'comments',
      source,
      transformer: (row) => ({
        body: row.body,
        avatar: row.avatar ?? null,
        postId: row.postId,
      }),
      validator: vine.compile(vine.object({})),
      form: () => [],
      table: () => [column('body'), column('avatar').image({ size: 32, rounded: true }), column('postId')],
    })

    const schema = await buildRelations({
      definitions: [relation.hasMany('comments', 'postId')],
      resolve: () => comments,
      ownerId: 7,
      ownerBase: '/admin/posts/7',
      pageUrl: '/admin/posts/7/edit',
      prefix: '/admin',
      active: 'comments',
      query: { page: 1, perPage: 15 },
      readOnly: false,
      can: () => true,
    })

    assert.deepEqual(
      schema!.table.columns.find((col) => col.key === 'avatar'),
      {
        key: 'avatar',
        label: 'Avatar',
        sortable: false,
        kind: 'image',
        format: { size: 32, rounded: true },
      }
    )
    const values = Object.fromEntries(schema!.table.rows.map((row) => [row.id, row.values.avatar]))
    assert.deepEqual(values, {
      1: '/admin/files/comments/a.png',
      2: 'https://cdn.example.com/a.png',
      3: null,
    })
  })

  test('a multi-select filter keeps the owner scope', async ({ assert }) => {
    const rows: CommentRow[] = [
      { id: 1, postId: 7, body: 'on this post', status: 'pending' },
      { id: 2, postId: 7, body: 'also here', status: 'approved' },
      { id: 3, postId: 9, body: 'elsewhere', status: 'spam' },
      { id: 4, postId: 9, body: 'other pending', status: 'pending' },
    ]
    const calls: ListParams[] = []
    const source: DataSource<CommentRow> = {
      async list(params) {
        calls.push(params)
        const statuses = params.filters?.status
        const matched = rows.filter((row) => {
          if (params.filters?.postId !== undefined && row.postId !== params.filters.postId) return false
          if (Array.isArray(statuses) && !statuses.includes(row.status)) return false
          return true
        })
        return {
          rows: matched.slice(0, params.perPage),
          total: matched.length,
          page: params.page,
          perPage: params.perPage,
        }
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

    const comments = defineResource<CommentRow>({
      name: 'comments',
      source,
      transformer: (row) => ({ body: row.body, status: row.status, postId: row.postId }),
      validator: vine.compile(vine.object({})),
      form: () => [],
      table: () => [column('body'), column('status'), column('postId')],
      filters: () => [
        filter.select('status').options([
          { value: 'pending', label: 'Pending' },
          { value: 'approved', label: 'Approved' },
          { value: 'spam', label: 'Spam' },
        ]).multiple(),
      ],
    })

    const schema = await buildRelations({
      definitions: [relation.hasMany('comments', 'postId')],
      resolve: () => comments,
      ownerId: 7,
      ownerBase: '/admin/posts/7',
      pageUrl: '/admin/posts/7/edit',
      prefix: '/admin',
      active: 'comments',
      query: { page: 1, perPage: 15, filters: { status: ['pending', 'spam'] } },
      readOnly: false,
      can: () => true,
    })

    assert.equal(schema!.tabs[0].badge, 2)
    assert.deepEqual(
      schema!.table.rows.map((row) => row.id),
      [1]
    )
    const filteredCall = calls.find((call) => Array.isArray(call.filters?.status))
    assert.deepEqual(filteredCall?.filters, { status: ['pending', 'spam'], postId: 7 })
    assert.isUndefined(filteredCall?.filterQueries?.postId)
  })

  test('a tab badge uses count() when the source has it', async ({ assert }) => {
    const { source, calls } = commentSource([
      { id: 1, postId: 7, body: 'one', status: 'pending' },
      { id: 2, postId: 7, body: 'two', status: 'pending' },
    ])
    let counted = 0
    source.count = async () => {
      counted += 1
      return 4
    }

    const comments = defineResource<CommentRow>({
      name: 'comments',
      source,
      transformer: (row) => ({ body: row.body }),
      validator: vine.compile(vine.object({})),
      form: () => [],
      table: () => [column('body')],
    })

    const schema = await buildRelations({
      definitions: [relation.hasMany('comments', 'postId')],
      resolve: () => comments,
      ownerId: 7,
      ownerBase: '/admin/posts/7',
      pageUrl: '/admin/posts/7/edit',
      prefix: '/admin',
      active: 'comments',
      query: { page: 1, perPage: 15 },
      readOnly: false,
      can: () => true,
    })

    assert.equal(schema!.tabs[0].badge, 4)
    assert.equal(counted, 1)
    assert.isTrue(calls.every((call) => call.perPage === 15))
  })

  test('a relation table never receives group and omits groups from the schema', async ({
    assert,
  }) => {
    const { source, calls } = commentSource([
      { id: 1, postId: 7, body: 'on this post', status: 'pending' },
    ])
    const comments = defineResource<CommentRow>({
      name: 'comments',
      source,
      transformer: (row) => ({ body: row.body, status: row.status }),
      validator: vine.compile(vine.object({})),
      form: () => [],
      table: () => [column('body'), column('status').badge()],
      groups: () => [group('status').label('Status')],
    })

    const schema = await buildRelations({
      definitions: [relation.hasMany('comments', 'postId')],
      resolve: () => comments,
      ownerId: 7,
      ownerBase: '/admin/posts/7',
      pageUrl: '/admin/posts/7/edit',
      prefix: '/admin',
      active: 'comments',
      query: { page: 1, perPage: 15, sort: { key: 'body', dir: 'asc' } },
      readOnly: false,
      can: () => true,
    })

    assert.notProperty(schema!.table, 'groups')
    assert.notProperty(schema!.table, 'group')
    assert.isTrue(calls.length > 0)
    for (const call of calls) assert.notProperty(call, 'group')
  })
})
