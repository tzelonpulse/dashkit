import { test } from '@japa/runner'
import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import { action, buildForm, buildTable, defineResource, type DataSource } from '../src/index.ts'
import { isActionAllowed } from '../src/schema/action_access.ts'
import { canFor } from '../src/controllers/handler_context.ts'
import { handleAction } from '../src/controllers/handlers.ts'
import { DashkitRegistry } from '../src/registry.ts'

interface Note {
  id: number
  status: string
  flagged: boolean
  locked: boolean
}

const http = {} as HttpContext

function allowCan(allowed: boolean) {
  return async () => allowed
}

test.group('isActionAllowed', () => {
  test('ability, visible, and hidden all have to pass', async ({ assert }) => {
    const record: Note = { id: 1, status: 'draft', flagged: false, locked: false }

    const open = action<Note>('publish').visible(() => true).hidden(() => false)
    assert.isTrue(await isActionAllowed(open, record, { http, can: allowCan(true) }))

    const noVisible = action<Note>('publish')
    assert.isTrue(await isActionAllowed(noVisible, record, { http, can: allowCan(true) }))

    const invisible = action<Note>('publish').visible(async () => false)
    assert.isFalse(await isActionAllowed(invisible, record, { http, can: allowCan(true) }))

    const hidden = action<Note>('publish').visible(() => true).hidden(async () => true)
    assert.isFalse(await isActionAllowed(hidden, record, { http, can: allowCan(true) }))

    const denied = action<Note>('publish').visible(() => {
      throw new Error('visible must not run when the ability denies')
    })
    assert.isFalse(await isActionAllowed(denied, record, { http, can: allowCan(false) }))

    let seen = ''
    const renamed = action<Note>('publish').ability('update')
    assert.isTrue(
      await isActionAllowed(renamed, record, {
        http,
        can: async (ability) => {
          seen = ability
          return true
        },
      })
    )
    assert.equal(seen, 'update')
  })

  test('buildForm, buildTable, and handleAction agree on the same inputs', async ({ assert }) => {
    const records: Note[] = [
      { id: 1, status: 'draft', flagged: false, locked: false },
      { id: 2, status: 'draft', flagged: false, locked: true },
      { id: 3, status: 'archived', flagged: false, locked: false },
      { id: 4, status: 'draft', flagged: true, locked: false },
    ]
    const ran: number[] = []

    const resource = defineResource<Note>({
      name: 'posts',
      authorize: ({ ability, record }) => {
        if (ability === 'update' && record && (record as Note).locked) return false
        return true
      },
      source: {
        async list(params) {
          return { rows: records, total: records.length, page: params.page, perPage: params.perPage }
        },
        async find(id) {
          return records.find((row) => row.id === Number(id)) ?? null
        },
        async create() {
          throw new Error('unused')
        },
        async update() {
          throw new Error('unused')
        },
        async delete() {},
      },
      transformer: (note) => ({ status: note.status }),
      validator: vine.object({}),
      form: () => [],
      table: () => [],
      actions: () => [
        action<Note>('publish')
          .ability('update')
          .visible((note) => note.status !== 'archived')
          .hidden((note) => note.flagged)
          .confirm({ heading: 'Publish?' })
          .run(async ({ record }) => {
            ran.push(record!.id)
            return { refresh: true }
          }),
      ],
    })

    const ctx = {} as HttpContext
    const can = canFor(resource, ctx)
    const table = await buildTable(resource, { page: 1, perPage: 15, prefix: '/admin', can, http: ctx })
    const registry = new DashkitRegistry()
    registry.register([resource])

    for (const record of records) {
      const form = await buildForm(resource, {
        operation: 'edit',
        record,
        prefix: '/admin',
        can,
        http: ctx,
      })
      const direct = await isActionAllowed(resource.actions!()[0], record, { http: ctx, can })
      const onForm = form.meta.actions.some((spec) => spec.name === 'publish')
      const onRow = table.rows.find((row) => row.id === record.id)!.actions.includes('publish')

      const state = { status: 0 }
      const response = {
        forbidden(body: unknown) {
          state.status = 403
          return body
        },
        notFound() {
          state.status = 404
          return this
        },
        badRequest() {
          state.status = 400
          return this
        },
        json() {
          state.status = 200
          return this
        },
      }
      await handleAction(
        {
          params: { resource: 'posts', name: 'publish' },
          request: {
            input(key: string) {
              return key === 'recordId' ? record.id : undefined
            },
          },
          response,
        } as unknown as HttpContext,
        registry
      )

      const executed = state.status === 200
      assert.equal(onForm, direct, `form disagreed for id ${record.id}`)
      assert.equal(onRow, direct, `table disagreed for id ${record.id}`)
      assert.equal(executed, direct, `handleAction disagreed for id ${record.id}`)
    }

    assert.deepEqual(ran, [1])
  })

  test('authorize runs once per (ability, record) inside a request', async ({ assert }) => {
    const records = [
      { id: 1, status: 'draft' },
      { id: 2, status: 'published' },
    ]
    let deleteCalls = 0

    const source = {
      async list(params: { page: number; perPage: number }) {
        return { rows: records, total: records.length, page: params.page, perPage: params.perPage }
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
    } as DataSource<(typeof records)[number]>

    const resource = defineResource({
      name: 'posts',
      source,
      authorize: ({ ability, record }) => {
        if (ability === 'delete') {
          deleteCalls += 1
          return (record as { status: string }).status === 'draft'
        }
        return true
      },
      transformer: (row) => ({ status: row.status }),
      validator: vine.object({}),
      form: () => [],
      table: () => [],
      actions: () => [
        action('trash')
          .ability('delete')
          .confirm({ heading: 'Trash?' })
          .run(async () => ({})),
      ],
    })

    const ctx = {} as HttpContext
    await buildTable(resource, {
      page: 1,
      perPage: 15,
      prefix: '/admin',
      can: canFor(resource, ctx),
      http: ctx,
    })

    // 2 rows × (delete ability + .ability('delete') action) collapses to one call each
    assert.equal(deleteCalls, 2)

    deleteCalls = 0
    const again = {} as HttpContext
    const first = canFor(resource, again)
    const second = canFor(resource, again)
    await first('delete', records[0])
    await second('delete', records[0])
    await second('delete', records[1])
    assert.equal(deleteCalls, 2)
  })
})
