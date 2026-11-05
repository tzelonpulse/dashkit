import { test } from '@japa/runner'
import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import { action, actions, buildForm, buildTable, defineResource, field, type DataSource } from '../src/index.ts'
import { handleAction } from '../src/controllers/handlers.ts'
import { DashkitRegistry } from '../src/registry.ts'
import type { ResourceDefinition } from '../src/define_resource.ts'

interface Row {
  id: number
  title: string
  status?: string
  sku?: string
}

function memorySource(rows: Row[], deleted: Array<string | number>, idKey = 'id'): DataSource<Row> {
  return {
    async list() {
      return { rows, total: rows.length, page: 1, perPage: 15 }
    },
    async find(id) {
      return (
        rows.find((row) => String((row as unknown as Record<string, unknown>)[idKey]) === String(id)) ??
        null
      )
    },
    async create() {
      throw new Error('unused')
    },
    async update() {
      throw new Error('unused')
    },
    async delete(id) {
      deleted.push(id)
      const index = rows.findIndex(
        (row) => String((row as unknown as Record<string, unknown>)[idKey]) === String(id)
      )
      if (index >= 0) rows.splice(index, 1)
    },
  }
}

function makeResource(options: {
  name?: string
  nav?: { label?: string }
  idKey?: string
  rows?: Row[]
  deleted?: Array<string | number>
  authorize?: ResourceDefinition<Row>['authorize']
  actions: ResourceDefinition<Row>['actions']
}) {
  const deleted = options.deleted ?? []
  const rows = options.rows ?? [{ id: 1, title: 'Hello', status: 'draft' }]
  return {
    deleted,
    resource: defineResource({
      name: options.name ?? 'posts',
      nav: options.nav,
      idKey: options.idKey,
      source: memorySource(rows, deleted, options.idKey ?? 'id'),
      transformer: (row) => ({ title: row.title }),
      validator: vine.object({ title: vine.string() }),
      form: () => [field.text('title')],
      table: () => [],
      authorize: options.authorize,
      actions: options.actions,
    }),
  }
}

async function run(
  resource: ResourceDefinition<Row>,
  name: string,
  input: Record<string, unknown>,
  prefix = '/admin'
) {
  const state = { status: 0, body: undefined as unknown }
  const registry = new DashkitRegistry()
  registry.prefix = prefix
  registry.register([resource])
  await handleAction(
    {
      params: { resource: resource.name, name },
      request: {
        input(key: string) {
          return input[key]
        },
      },
      response: {
        forbidden(body: unknown) {
          state.status = 403
          state.body = body
          return body
        },
        notFound(body: unknown) {
          state.status = 404
          state.body = body
          return body
        },
        badRequest(body: unknown) {
          state.status = 400
          state.body = body
          return body
        },
        json(body: unknown) {
          state.status = 200
          state.body = body
          return body
        },
      },
    } as unknown as HttpContext,
    registry
  )
  return state
}

test.group('prebuilt delete actions', () => {
  test('delete() resolves record confirm copy from the resource labels', async ({ assert }) => {
    const { resource } = makeResource({ actions: () => [actions.delete()] })
    const schema = await buildForm(resource, {
      operation: 'edit',
      record: { id: 1, title: 'Hello' },
      prefix: '/admin',
    })

    assert.deepEqual(schema.meta.actions[0], {
      name: 'delete',
      label: 'Delete',
      color: 'danger',
      url: '/admin/posts/actions/delete',
      confirm: { heading: 'Delete post?', body: 'This cannot be undone.', submit: 'Delete' },
    })
  })

  test('a nav label supplies both the record heading and the bulk heading', async ({ assert }) => {
    const { resource } = makeResource({
      name: 'stories',
      nav: { label: 'Articles' },
      actions: () => [actions.delete(), actions.bulkDelete()],
    })
    const table = await buildTable(resource, { page: 1, perPage: 15, prefix: '/admin' })

    assert.equal(table.meta.actions[0].confirm?.heading, 'Delete article?')
    assert.equal(table.meta.bulkActions[0].confirm?.heading, 'Delete selected articles?')
  })

  test('bulkDelete confirm merges a body override into the default heading', async ({ assert }) => {
    const { resource } = makeResource({
      actions: () => [actions.bulkDelete().confirm({ body: 'Published posts will be skipped.' })],
    })
    const table = await buildTable(resource, { page: 1, perPage: 15, prefix: '/admin' })

    assert.deepEqual(table.meta.bulkActions[0], {
      name: 'bulkDelete',
      label: 'Delete selected',
      color: 'danger',
      url: '/admin/posts/actions/bulkDelete',
      confirm: { heading: 'Delete selected posts?', body: 'Published posts will be skipped.' },
      bulk: true,
    })
  })

  test('.label() changes the button and leaves the default submit', async ({ assert }) => {
    const { resource } = makeResource({
      actions: () => [actions.delete().label('Remove')],
    })
    const schema = await buildForm(resource, {
      operation: 'edit',
      record: { id: 1, title: 'Hello' },
      prefix: '/admin',
    })

    assert.equal(schema.meta.actions[0].label, 'Remove')
    assert.equal(schema.meta.actions[0].confirm?.submit, 'Delete')
  })

  test('.run() throws because the prebuilt handler is owned', ({ assert }) => {
    assert.throws(
      () => actions.delete().run(async () => {}),
      'Action "delete" is prebuilt; use .before()/.after() instead of .run()'
    )
    assert.throws(
      () => actions.bulkDelete().run(async () => {}),
      'Action "bulkDelete" is prebuilt; use .before()/.after() instead of .run()'
    )
  })

  test('a confirm without a heading throws when the action has no default', async ({ assert }) => {
    const { resource } = makeResource({
      actions: () => [action('archive').confirm({ body: 'No heading' })],
    })

    await assert.rejects(
      () => buildTable(resource, { page: 1, perPage: 15, prefix: '/admin' }),
      'Action "archive" .confirm() needs a heading'
    )
  })

  test('a denial with a message disables the prebuilt delete', async ({ assert }) => {
    const { resource } = makeResource({ actions: () => [actions.delete()] })
    const table = await buildTable(resource, {
      page: 1,
      perPage: 15,
      prefix: '/admin',
      can: async () => false,
      access: async () => ({ allowed: false, message: 'Only drafts can be deleted' }),
    })

    assert.deepEqual(table.rows[0].disabledActions, { delete: 'Only drafts can be deleted' })
    assert.deepEqual(table.rows[0].actions, [])
  })

  test('a denial without a message hides the prebuilt delete', async ({ assert }) => {
    const { resource } = makeResource({ actions: () => [actions.delete()] })
    const table = await buildTable(resource, {
      page: 1,
      perPage: 15,
      prefix: '/admin',
      can: async () => false,
      access: async () => ({ allowed: false }),
    })

    assert.deepEqual(table.rows[0].actions, [])
    assert.notProperty(table.rows[0], 'disabledActions')
  })

  test('a disabled delete button does not carry confirm copy', async ({ assert }) => {
    const { resource } = makeResource({
      actions: () => [actions.delete()],
      authorize: () => ({ allowed: false, message: 'Only drafts can be deleted' }),
    })
    const schema = await buildForm(resource, {
      operation: 'edit',
      record: { id: 1, title: 'Hello' },
      prefix: '/admin',
      can: async () => false,
      access: async () => ({ allowed: false, message: 'Only drafts can be deleted' }),
    })

    assert.notProperty(schema.meta.actions[0], 'confirm')
    assert.equal(schema.meta.disabledActions?.delete, 'Only drafts can be deleted')
  })

  test('record context redirects to the registry index and toasts the singular', async ({
    assert,
  }) => {
    const deleted: Array<string | number> = []
    const { resource } = makeResource({
      name: 'posts',
      deleted,
      actions: () => [actions.delete()],
    })
    const state = await run(resource, 'delete', { recordId: 1, context: 'record' }, '/hq')

    assert.equal(state.status, 200)
    assert.deepEqual(state.body, {
      redirect: '/hq/posts',
      toast: { type: 'success', message: 'Post deleted' },
    })
    assert.deepEqual(deleted, [1])
  })

  test('table context refreshes in place', async ({ assert }) => {
    const { resource } = makeResource({ actions: () => [actions.delete()] })
    const state = await run(resource, 'delete', { recordId: 1, context: 'table' })

    assert.deepEqual(state.body, {
      refresh: true,
      toast: { type: 'success', message: 'Post deleted' },
    })
  })

  test('a record delete without context still redirects', async ({ assert }) => {
    const { resource } = makeResource({ actions: () => [actions.delete()] })
    const state = await run(resource, 'delete', { recordId: 1 })

    assert.deepEqual((state.body as { redirect?: string }).redirect, '/admin/posts')
  })

  test('a bulk delete without context refreshes', async ({ assert }) => {
    const { resource } = makeResource({
      rows: [
        { id: 1, title: 'A' },
        { id: 2, title: 'B' },
      ],
      actions: () => [actions.bulkDelete()],
    })
    const state = await run(resource, 'bulkDelete', { recordIds: [1, 2] })

    assert.equal((state.body as { refresh?: boolean }).refresh, true)
    assert.equal((state.body as { toast: { message: string } }).toast.message, '2 posts deleted')
  })

  test('bulk delete toasts the skipped count from the context', async ({ assert }) => {
    const deleted: Array<string | number> = []
    const { resource } = makeResource({
      deleted,
      rows: [
        { id: 1, title: 'A', status: 'draft' },
        { id: 2, title: 'B', status: 'draft' },
        { id: 3, title: 'C', status: 'published' },
      ],
      authorize: ({ ability, record }) => {
        const row = record as Row | undefined
        if (ability === 'delete' && row?.status === 'published') return false
        return true
      },
      actions: () => [actions.bulkDelete()],
    })
    const state = await run(resource, 'bulkDelete', { recordIds: [1, 2, 3], context: 'table' })

    assert.equal(state.status, 200)
    assert.deepEqual(deleted, [1, 2])
    assert.deepEqual(state.body, {
      refresh: true,
      toast: { type: 'success', message: '2 posts deleted, 1 skipped' },
    })
  })

  test('a single delete toasts the capitalized singular', async ({ assert }) => {
    const { resource } = makeResource({ actions: () => [actions.delete()] })
    const state = await run(resource, 'delete', { recordId: 1, context: 'record' })

    assert.equal((state.body as { toast: { message: string } }).toast.message, 'Post deleted')
  })

  test('a bulk delete of one record uses the lowercase singular', async ({ assert }) => {
    const { resource } = makeResource({ actions: () => [actions.bulkDelete()] })
    const state = await run(resource, 'bulkDelete', { recordIds: [1] })

    assert.equal((state.body as { toast: { message: string } }).toast.message, '1 post deleted')
  })

  test('successNotification replaces the default toast', async ({ assert }) => {
    const { resource } = makeResource({
      actions: () => [actions.delete().successNotification('Removed')],
    })
    const state = await run(resource, 'delete', { recordId: 1, context: 'record' })

    assert.equal((state.body as { toast: { message: string } }).toast.message, 'Removed')
  })

  test('a successNotification function sees skipped and the resource labels', async ({
    assert,
  }) => {
    const { resource } = makeResource({
      rows: [
        { id: 1, title: 'A', status: 'draft' },
        { id: 2, title: 'B', status: 'published' },
      ],
      authorize: ({ record }) => (record as Row | undefined)?.status !== 'published',
      actions: () => [
        actions
          .bulkDelete<Row>()
          .successNotification((ctx) => `${ctx.skipped} ${ctx.resource.labels.plural} skipped`),
      ],
    })
    const state = await run(resource, 'bulkDelete', { recordIds: [1, 2] })

    assert.equal((state.body as { toast: { message: string } }).toast.message, '1 posts skipped')
    assert.equal((state.body as { skipped: number }).skipped, 1)
  })

  test('before and after wrap a hand-written action', async ({ assert }) => {
    const order: string[] = []
    const { resource } = makeResource({
      actions: () => [
        action('x')
          .before(() => {
            order.push('before')
          })
          .after(() => {
            order.push('after')
          })
          .run(async () => {
            order.push('run')
          }),
      ],
    })

    const state = await run(resource, 'x', { recordId: 1 })

    assert.equal(state.status, 200)
    assert.deepEqual(order, ['before', 'run', 'after'])
  })

  test('delete uses the resource id key', async ({ assert }) => {
    const deleted: Array<string | number> = []
    const { resource } = makeResource({
      idKey: 'sku',
      deleted,
      rows: [{ id: 0, sku: 'abc', title: 'Hello' }],
      actions: () => [actions.delete()],
    })
    await run(resource, 'delete', { recordId: 'abc', context: 'table' })

    assert.deepEqual(deleted, ['abc'])
  })

  test('before and after run once around the whole bulk set', async ({ assert }) => {
    const order: string[] = []
    const deleted: Array<string | number> = []
    const { resource } = makeResource({
      deleted,
      rows: [
        { id: 1, title: 'A' },
        { id: 2, title: 'B' },
      ],
      actions: () => [
        actions
          .bulkDelete<Row>()
          .before(() => {
            order.push('before')
          })
          .after(() => {
            order.push('after')
          }),
      ],
    })
    const original = resource.source.delete.bind(resource.source)
    resource.source.delete = async (id) => {
      order.push(`delete ${id}`)
      await original(id)
    }

    const state = await run(resource, 'bulkDelete', { recordIds: [1, 2], context: 'table' })

    assert.equal(state.status, 200)
    assert.deepEqual(order, ['before', 'delete 1', 'delete 2', 'after'])
    assert.deepEqual(deleted, [1, 2])
  })

  test('cancel() deletes nothing, skips after, and returns an error toast', async ({ assert }) => {
    const order: string[] = []
    const deleted: Array<string | number> = []
    const { resource } = makeResource({
      deleted,
      actions: () => [
        actions
          .delete<Row>()
          .before((ctx) => {
            order.push('before')
            ctx.cancel('Keep it')
          })
          .after(() => {
            order.push('after')
          }),
      ],
    })
    const state = await run(resource, 'delete', { recordId: 1, context: 'record' })

    assert.equal(state.status, 200)
    assert.deepEqual(state.body, { toast: { type: 'error', message: 'Keep it' } })
    assert.deepEqual(deleted, [])
    assert.deepEqual(order, ['before'])
  })

  test('cancel() without a message uses a generic error toast', async ({ assert }) => {
    const { resource } = makeResource({
      actions: () => [actions.delete().before((ctx) => ctx.cancel())],
    })
    const state = await run(resource, 'delete', { recordId: 1 })

    assert.deepEqual(state.body, { toast: { type: 'error', message: 'Action cancelled' } })
  })

  test('a throw in before is not turned into a cancel', async ({ assert }) => {
    const deleted: Array<string | number> = []
    const order: string[] = []
    const { resource } = makeResource({
      deleted,
      actions: () => [
        actions
          .delete()
          .before(() => {
            throw new Error('disk full')
          })
          .after(() => {
            order.push('after')
          }),
      ],
    })

    await assert.rejects(
      () => run(resource, 'delete', { recordId: 1, context: 'record' }),
      /disk full/
    )
    assert.deepEqual(deleted, [])
    assert.deepEqual(order, [])
  })

  test('a throw from source.delete stops the bulk loop and skips after', async ({ assert }) => {
    const deleted: Array<string | number> = []
    const order: string[] = []
    const { resource } = makeResource({
      rows: [
        { id: 1, title: 'A' },
        { id: 2, title: 'B' },
        { id: 3, title: 'C' },
      ],
      actions: () => [
        actions.bulkDelete().after(() => {
          order.push('after')
        }),
      ],
    })
    resource.source.delete = async (id) => {
      if (Number(id) === 2) throw new Error('disk full')
      deleted.push(id)
    }

    await assert.rejects(() => run(resource, 'bulkDelete', { recordIds: [1, 2, 3] }), /disk full/)
    assert.deepEqual(deleted, [1])
    assert.deepEqual(order, [])
  })
})
