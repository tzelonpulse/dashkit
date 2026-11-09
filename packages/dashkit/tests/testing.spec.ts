import { AssertionError } from 'node:assert'
import { test } from '@japa/runner'
import type { ActionSpec, FormSchema, SchemaNode, TableSchema } from '../src/index.ts'
import {
  assertActionAvailable,
  assertActionDisabled,
  assertActionFlash,
  assertActionHidden,
  assertActionRedirect,
  assertFieldVisible,
  assertFormHasField,
  assertRowsInclude,
  assertTableHasColumns,
} from '../src/testing/index.ts'

function column(key: string): TableSchema['columns'][number] {
  return { key, label: key, sortable: false, kind: 'text' }
}

function spec(name: string, bulk = false): ActionSpec {
  return {
    name,
    label: name,
    color: 'default',
    url: `/admin/posts/actions/${name}`,
    ...(bulk ? { bulk: true } : {}),
  }
}

function table(options: {
  columns?: string[]
  rows: TableSchema['rows']
  actions?: ActionSpec[]
  bulkActions?: ActionSpec[]
}): TableSchema {
  return {
    resource: 'posts',
    columns: (options.columns ?? ['title']).map((key) => column(key)),
    rows: options.rows,
    pagination: { page: 1, perPage: 15, total: options.rows.length, lastPage: 1 },
    sort: null,
    search: null,
    filters: {},
    filterIndicators: [],
    meta: {
      idKey: 'id',
      urls: { index: '/admin/posts', create: '/admin/posts/create' },
      prefix: '/admin',
      abilities: { create: true },
      actions: options.actions ?? [],
      bulkActions: options.bulkActions ?? [],
      filters: [],
    },
  }
}

function row(
  id: string | number,
  values: Record<string, unknown>,
  actions: string[] = [],
  disabledActions?: Record<string, string>
): TableSchema['rows'][number] {
  return {
    id,
    values,
    abilities: { view: true, update: true, delete: true },
    actions,
    ...(disabledActions ? { disabledActions } : {}),
  }
}

function text(key: string, visible = true): SchemaNode {
  return { type: 'text', key, label: key, value: null, visible, reactive: false }
}

function form(layout: SchemaNode[], actions: ActionSpec[] = [], disabledActions?: Record<string, string>): FormSchema {
  return {
    resource: 'posts',
    operation: 'edit',
    record: { id: 7 },
    layout,
    meta: {
      submit: { method: 'put', url: '/admin/posts/7' },
      reloadOn: [],
      abilities: { update: true },
      actions,
      ...(disabledActions ? { disabledActions } : {}),
    },
  }
}

function thrown(run: () => void): AssertionError {
  try {
    run()
  } catch (error) {
    if (error instanceof AssertionError) return error
    throw error
  }
  throw new Error('expected AssertionError')
}

test.group('dashkit/testing', () => {
  test('column presence ignores order and extra columns', () => {
    const posts = table({
      columns: ['status', 'title', 'author'],
      rows: [],
    })
    assertTableHasColumns(posts, ['title', 'status'])
  })

  test('a missing column names the gap', ({ assert }) => {
    const error = thrown(() => assertTableHasColumns(table({ columns: ['title'], rows: [] }), ['title', 'status']))
    assert.equal(error.message, 'table is missing columns: status (columns: title)')
    assert.deepEqual(error.expected, ['title', 'status'])
    assert.deepEqual(error.actual, ['title'])
  })

  test('exact requires the same columns in that order', ({ assert }) => {
    const posts = table({ columns: ['title', 'status'], rows: [] })
    assertTableHasColumns(posts, ['title', 'status'], { exact: true })

    const order = thrown(() => assertTableHasColumns(posts, ['status', 'title'], { exact: true }))
    assert.equal(order.message, 'table columns are title, status; expected status, title in that order')
    assert.deepEqual(order.expected, ['status', 'title'])
    assert.deepEqual(order.actual, ['title', 'status'])

    const extra = thrown(() => assertTableHasColumns(posts, ['title'], { exact: true }))
    assert.equal(extra.message, 'table columns are title, status; expected title in that order')
  })

  test('a row matches values by subset, keyed by id when given', () => {
    const posts = table({
      columns: ['title', 'status'],
      rows: [
        row(7, { title: 'Hello', status: 'draft', secret: 'no' }),
        row('sku-2', { title: 'Other', status: 'published' }),
      ],
    })
    assertRowsInclude(posts, [
      { id: 7, title: 'Hello' },
      { id: 'sku-2', status: 'published' },
      { title: 'Hello', status: 'draft' },
    ])
  })

  test('a missing row id names the rows that exist', ({ assert }) => {
    const posts = table({
      rows: [row(1, { title: 'A' }), row(2, { title: 'B' }), row(3, { title: 'C' })],
      actions: [spec('delete')],
    })
    const fromRows = thrown(() => assertRowsInclude(posts, [{ id: 7, title: 'A' }]))
    const fromAction = thrown(() => assertActionAvailable(posts, 'delete', 7))
    assert.equal(fromRows.message, 'no row with id 7 (rows: 1, 2, 3)')
    assert.equal(fromAction.message, 'no row with id 7 (rows: 1, 2, 3)')
    assert.deepEqual(fromRows.expected, 7)
    assert.deepEqual(fromRows.actual, [1, 2, 3])
  })

  test('a row that misses a value names that partial', ({ assert }) => {
    const posts = table({ rows: [row(7, { title: 'Hello', status: 'draft' })] })
    const error = thrown(() => assertRowsInclude(posts, [{ id: 7, title: 'Nope' }]))
    assert.equal(error.message, 'row 7 values do not include {"title":"Nope"} (title: "Hello")')
    assert.deepEqual(error.expected, { title: 'Nope' })
    assert.deepEqual(error.actual, { title: 'Hello' })
  })

  test('a field nested in a layout or repeater is found when it is visible', () => {
    const schema = form([
      {
        type: 'tabs',
        key: 'tabs-0',
        children: [
          {
            type: 'tab',
            key: 'content',
            label: 'Content',
            children: [
              {
                type: 'grid',
                key: 'grid-0',
                columns: { md: 2 },
                children: [text('title')],
              },
            ],
          },
        ],
      },
      {
        type: 'fieldset',
        key: 'blocks-set',
        label: 'Blocks',
        children: [
          {
            type: 'repeater',
            key: 'blocks',
            label: 'Blocks',
            value: [],
            visible: true,
            reactive: false,
            min: 0,
            reorderable: false,
            template: [text('heading')],
          },
        ],
      },
    ])
    assertFormHasField(schema, 'title')
    assertFormHasField(schema, 'blocks')
    assertFormHasField(schema, 'heading')
    assertFieldVisible(schema, 'heading')
  })

  test('a missing field lists the keys that exist', ({ assert }) => {
    const error = thrown(() => assertFormHasField(form([text('title'), text('body')]), 'status'))
    assert.equal(error.message, 'form has no field "status" (fields: title, body)')
    assert.deepEqual(error.expected, 'status')
    assert.deepEqual(error.actual, ['title', 'body'])
  })

  test('a hidden field is not visible', ({ assert }) => {
    const error = thrown(() => assertFieldVisible(form([text('publishedAt', false)]), 'publishedAt'))
    assert.equal(error.message, 'field "publishedAt" is not visible')
    assert.equal(error.expected, true)
    assert.equal(error.actual, false)
  })

  test('a table row action and a bulk action are available', () => {
    const posts = table({
      rows: [row(7, { title: 'Hello' }, ['delete', 'changeAuthor'])],
      actions: [spec('delete'), spec('changeAuthor')],
      bulkActions: [spec('bulkDelete', true)],
    })
    assertActionAvailable(posts, 'delete', 7)
    assertActionAvailable(posts, 'bulkDelete')
  })

  test('a form action is available, disabled with a message, or hidden', () => {
    const schema = form(
      [text('title')],
      [spec('delete'), spec('changeAuthor')],
      { delete: 'Only drafts can be deleted' }
    )
    assertActionAvailable(schema, 'changeAuthor')
    assertActionDisabled(schema, 'delete', 'Only drafts can be deleted')
    assertActionHidden(schema, 'publish')
  })

  test('a table action is disabled only when the row omits it and the message matches', ({ assert }) => {
    const posts = table({
      rows: [row(7, { title: 'Hello' }, ['changeAuthor'], { delete: 'Only drafts can be deleted' })],
      actions: [spec('delete'), spec('changeAuthor')],
    })
    assertActionDisabled(posts, 'delete', 7, 'Only drafts can be deleted')

    const wrong = thrown(() => assertActionDisabled(posts, 'delete', 7, 'nope'))
    assert.equal(
      wrong.message,
      'action "delete" is disabled with "Only drafts can be deleted", expected "nope"'
    )
    assert.equal(wrong.expected, 'nope')
    assert.equal(wrong.actual, 'Only drafts can be deleted')
  })

  test('a disabled action is not available and not hidden', ({ assert }) => {
    const posts = table({
      rows: [row(7, { title: 'Hello' }, [], { delete: 'Only drafts can be deleted' })],
      actions: [spec('delete')],
    })
    const available = thrown(() => assertActionAvailable(posts, 'delete', 7))
    assert.equal(
      available.message,
      'action "delete" is disabled on row 7: Only drafts can be deleted'
    )
    const hidden = thrown(() => assertActionHidden(posts, 'delete', 7))
    assert.equal(hidden.message, 'action "delete" is disabled on row 7, not hidden')
    assert.equal(hidden.actual, 'Only drafts can be deleted')
  })

  test('an action the row does not list is hidden', ({ assert }) => {
    const posts = table({
      rows: [row(2, { title: 'Published' }, ['shelve'])],
      actions: [spec('publish'), spec('shelve')],
    })
    assertActionHidden(posts, 'publish', 2)

    const shown = thrown(() => assertActionHidden(posts, 'shelve', 2))
    assert.equal(shown.message, 'action "shelve" is available on row 2, not hidden')
  })

  test('flash matches a success pattern or an error string', () => {
    assertActionFlash(
      { flashMessages: () => ({ success: 'Post deleted' }) },
      { success: /Post deleted/ }
    )
    assertActionFlash(
      { flashMessages: () => ({ error: 'Bulk action requires recordIds' }) },
      { error: 'Bulk action requires recordIds' }
    )
  })

  test('a flash mismatch prints every flashed key', ({ assert }) => {
    const error = thrown(() =>
      assertActionFlash(
        { flashMessages: () => ({ error: 'Nope', notice: 'hi' }) },
        { success: 'Post deleted' }
      )
    )
    assert.equal(
      error.message,
      'expected flash success "Post deleted" (flashed: error="Nope", notice="hi")'
    )
    assert.deepEqual(error.actual, { error: 'Nope', notice: 'hi' })
  })

  test('a followed inertia page still exposes success and error', () => {
    const response = {
      flashMessages: () => ({ input: 'kept' }),
      body: () => ({ component: 'dashkit/index', props: { flash: { success: 'Post deleted' } }, url: '/admin/posts' }),
    }
    assertActionFlash(response, { success: 'Post deleted' })

    const denied = {
      flashMessages: () => ({}),
      body: () => ({ props: { flash: { error: 'Action cancelled' } } }),
    }
    assertActionFlash(denied, { error: /cancelled/ })
  })

  test('redirect matches a path, or the referer when back is set', () => {
    const followed = {
      header: () => undefined,
      redirects: () => ['http://127.0.0.1:3333/admin/posts?page=2'],
      body: () => ({ url: '/admin/posts?page=2' }),
    }
    assertActionRedirect(followed, '/admin/posts')
    assertActionRedirect(followed, '/admin/posts?page=2')

    const unfollowed = {
      header: (name: string) => (name === 'location' ? '/admin/posts' : undefined),
      redirects: () => [],
      body: () => '',
      request: { request: { get: (name: string) => (name.toLowerCase() === 'referer' ? '/admin/posts/7/edit' : '') } },
    }
    assertActionRedirect(unfollowed, '/admin/posts')
    assertActionRedirect(
      {
        ...unfollowed,
        header: () => undefined,
        body: () => ({ url: '/admin/posts/7/edit' }),
      },
      { back: true }
    )
  })

  test('a redirect mismatch names the location', ({ assert }) => {
    const response = {
      header: () => undefined,
      redirects: () => [],
      body: () => ({ url: '/admin/posts' }),
      request: { request: { get: () => '/admin/posts?page=2' } },
    }
    const path = thrown(() => assertActionRedirect(response, '/admin/comments'))
    assert.equal(path.message, 'expected redirect /admin/comments, location was /admin/posts')
    assert.equal(path.expected, '/admin/comments')
    assert.equal(path.actual, '/admin/posts')

    const back = thrown(() => assertActionRedirect(response, { back: true }))
    assert.equal(back.message, 'expected redirect back to /admin/posts?page=2, location was /admin/posts')
  })

  test('a bulk action with no row id is hidden only when it is off the bulk list', ({ assert }) => {
    const posts = table({
      rows: [row(7, { title: 'Hello' }, ['delete'])],
      actions: [spec('delete')],
      bulkActions: [spec('bulkDelete', true)],
    })
    assertActionHidden(posts, 'archive')
    const shown = thrown(() => assertActionHidden(posts, 'bulkDelete'))
    assert.equal(shown.message, 'action "bulkDelete" is available on the table, not hidden')
    assert.deepEqual(shown.actual, ['bulkDelete'])
    const rowAction = thrown(() => assertActionHidden(posts, 'delete'))
    assert.equal(rowAction.message, 'action "delete" needs a record id (rows: 7)')
  })
})
