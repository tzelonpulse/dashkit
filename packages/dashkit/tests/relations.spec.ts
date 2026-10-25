import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import {
  buildRelations,
  column,
  defineResource,
  filter,
  relation,
  type DataSource,
  type ListParams,
} from '../src/index.ts'

interface CommentRow {
  id: number
  postId: number
  body: string
  status: string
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
})
