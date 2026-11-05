import { test } from '@japa/runner'
import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import {
  action,
  buildForm,
  buildTable,
  defineResource,
  field,
  type AccessFn,
  type CanFn,
  type DataSource,
} from '../src/index.ts'
import { resolveActionAccess, toAccessResult } from '../src/schema/action_access.ts'
import { accessFor, canFor } from '../src/controllers/handler_context.ts'
import { handleAction } from '../src/controllers/handlers.ts'
import { DashkitRegistry } from '../src/registry.ts'

interface Note {
  id: number
  status: string
  flagged: boolean
  locked: boolean
}

const http = {} as HttpContext

function allowCan(allowed: boolean): CanFn {
  return async () => allowed
}

function gate(can: CanFn, access?: AccessFn) {
  return {
    http,
    can,
    access:
      access ??
      (async (ability: string, record?: unknown) => ({
        allowed: Boolean(await can(ability, record)),
      })),
  }
}

test.group('resolveActionAccess', () => {
  test('ability, visible, and hidden all have to pass', async ({ assert }) => {
    const record: Note = { id: 1, status: 'draft', flagged: false, locked: false }

    const open = action<Note>('publish').visible(() => true).hidden(() => false)
    assert.deepEqual(await resolveActionAccess(open, record, gate(allowCan(true))), {
      state: 'allowed',
    })

    const noVisible = action<Note>('publish')
    assert.deepEqual(await resolveActionAccess(noVisible, record, gate(allowCan(true))), {
      state: 'allowed',
    })

    const invisible = action<Note>('publish').visible(async () => false)
    assert.deepEqual(await resolveActionAccess(invisible, record, gate(allowCan(true))), {
      state: 'hidden',
    })

    const hidden = action<Note>('publish').visible(() => true).hidden(async () => true)
    assert.deepEqual(await resolveActionAccess(hidden, record, gate(allowCan(true))), {
      state: 'hidden',
    })

    let seen = ''
    const renamed = action<Note>('publish').ability('update')
    assert.deepEqual(
      await resolveActionAccess(renamed, record, {
        ...gate(
          async (ability) => {
            seen = ability
            return true
          }
        ),
      }),
      { state: 'allowed' }
    )
    assert.equal(seen, 'update')
  })

  test('visible and hidden run before the ability, so a policy message cannot disable them', async ({
    assert,
  }) => {
    const record: Note = { id: 1, status: 'draft', flagged: false, locked: false }
    let abilityCalls = 0
    const access: AccessFn = async () => {
      abilityCalls += 1
      return { allowed: false, message: 'Only drafts can be deleted' }
    }
    const ctx = gate(allowCan(false), access)

    const invisible = action<Note>('publish').authorizationTooltip().visible(() => false)
    assert.deepEqual(await resolveActionAccess(invisible, record, ctx), { state: 'hidden' })

    const concealed = action<Note>('publish').authorizationTooltip().hidden(async () => true)
    assert.deepEqual(await resolveActionAccess(concealed, record, ctx), { state: 'hidden' })
    assert.equal(abilityCalls, 0)
  })

  test('a denial without a message stays hidden when the action opts into a tooltip', async ({
    assert,
  }) => {
    const record: Note = { id: 1, status: 'draft', flagged: false, locked: false }
    const opted = action<Note>('publish').authorizationTooltip()

    assert.deepEqual(
      await resolveActionAccess(opted, record, gate(allowCan(false), async () => ({ allowed: false }))),
      { state: 'hidden' }
    )
    assert.deepEqual(
      await resolveActionAccess(
        opted,
        record,
        gate(allowCan(false), async () => ({ allowed: false, message: '' }))
      ),
      { state: 'hidden' }
    )
  })

  test('a denial message with authorizationTooltip disables the record action', async ({
    assert,
  }) => {
    const record: Note = { id: 1, status: 'published', flagged: false, locked: false }
    const opted = action<Note>('delete').authorizationTooltip()
    assert.deepEqual(
      await resolveActionAccess(
        opted,
        record,
        gate(allowCan(false), async () => ({ allowed: false, message: 'Only drafts can be deleted' }))
      ),
      { state: 'disabled', message: 'Only drafts can be deleted' }
    )
  })

  test('a denial message without authorizationTooltip hides the action', async ({ assert }) => {
    const record: Note = { id: 1, status: 'published', flagged: false, locked: false }
    const plain = action<Note>('delete')
    assert.deepEqual(
      await resolveActionAccess(
        plain,
        record,
        gate(allowCan(false), async () => ({ allowed: false, message: 'Only drafts can be deleted' }))
      ),
      { state: 'hidden' }
    )
  })

  test('authorizationTooltip on a header action with no record stays hidden', async ({ assert }) => {
    const header = action<Note>('export').authorizationTooltip()
    assert.deepEqual(
      await resolveActionAccess(
        header,
        null,
        gate(allowCan(false), async () => ({ allowed: false, message: 'Exports are closed' }))
      ),
      { state: 'hidden' }
    )
  })

  test('authorizationTooltip on a bulk action stays hidden', async ({ assert }) => {
    const record: Note = { id: 1, status: 'published', flagged: false, locked: false }
    const bulk = action<Note>('bulkDelete').bulk().authorizationTooltip()
    assert.deepEqual(
      await resolveActionAccess(
        bulk,
        record,
        gate(allowCan(false), async () => ({ allowed: false, message: 'Only drafts can be deleted' }))
      ),
      { state: 'hidden' }
    )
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
      const direct = await resolveActionAccess(resource.actions!()[0], record, {
        http: ctx,
        can,
        access: async (ability, row) => ({ allowed: Boolean(await can(ability, row)) }),
      })
      const allowed = direct.state === 'allowed'
      const onForm = form.meta.actions.some((spec) => spec.name === 'publish')
      const onRow = table.rows.find((row) => row.id === record.id)!.actions.includes('publish')

      const state = { status: 0, flash: '' }
      await handleAction(
        {
          params: { resource: 'posts', name: 'publish' },
          request: {
            input(key: string) {
              return key === 'recordId' ? record.id : undefined
            },
          },
          session: {
            flash(key: string) {
              state.flash = key
            },
          },
          response: {
            notFound() {
              state.status = 404
              return this
            },
            badRequest() {
              state.status = 400
              return this
            },
            redirect() {
              return {
                toPath() {
                  state.status = 200
                },
                back() {
                  state.status = state.flash === 'error' ? 403 : 200
                },
              }
            },
          },
        } as unknown as HttpContext,
        registry
      )

      const executed = state.status === 200
      assert.equal(onForm, allowed, `form disagreed for id ${record.id}`)
      assert.equal(onRow, allowed, `table disagreed for id ${record.id}`)
      assert.equal(executed, allowed, `handleAction disagreed for id ${record.id}`)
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
      access: accessFor(resource, ctx),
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

  test('canFor stays denied when the hook returns a denial object', async ({ assert }) => {
    const resource = defineResource({
      name: 'posts',
      authorize: () => ({ allowed: false, message: 'Only drafts can be deleted' }),
      source: {
        async list() {
          return { rows: [], total: 0, page: 1, perPage: 15 }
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
      } as DataSource<{ id: number }>,
      transformer: () => ({}),
      validator: vine.object({}),
      form: () => [],
      table: () => [],
    })

    const can = canFor(resource, {} as HttpContext)
    const record = { id: 1 }
    // An AccessResult object is truthy. canFor must still return false.
    if (await can('delete', record)) {
      assert.fail('a denial object was treated as allowed')
    }
    assert.isFalse(await can('delete', record))
  })

  test('canFor and accessFor share one normalized memo entry', async ({ assert }) => {
    let calls = 0
    const resource = defineResource({
      name: 'posts',
      authorize: () => {
        calls += 1
        return { allowed: false, message: 'Only drafts can be deleted' }
      },
      source: {
        async list() {
          return { rows: [], total: 0, page: 1, perPage: 15 }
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
      } as DataSource<{ id: number }>,
      transformer: () => ({}),
      validator: vine.object({}),
      form: () => [],
      table: () => [],
    })

    const ctx = {} as HttpContext
    const record = { id: 4 }
    assert.isFalse(await canFor(resource, ctx)('delete', record))
    assert.deepEqual(await accessFor(resource, ctx)('delete', record), {
      allowed: false,
      message: 'Only drafts can be deleted',
    })
    assert.equal(calls, 1)
  })

  test('toAccessResult keeps booleans message-free and drops an empty message', ({ assert }) => {
    assert.deepEqual(toAccessResult(true), { allowed: true })
    assert.deepEqual(toAccessResult(false), { allowed: false })
    assert.deepEqual(toAccessResult({ allowed: false }), { allowed: false })
    assert.deepEqual(toAccessResult({ allowed: false, message: '' }), { allowed: false })
    assert.deepEqual(toAccessResult({ allowed: false, message: 'Only drafts can be deleted' }), {
      allowed: false,
      message: 'Only drafts can be deleted',
    })
    assert.deepEqual(toAccessResult({ allowed: true, message: 'unused' }), { allowed: true })
  })

  test('buildForm, buildTable, and handleAction agree on a disabled record action', async ({
    assert,
  }) => {
    const records: Note[] = [
      { id: 1, status: 'draft', flagged: false, locked: false },
      { id: 2, status: 'published', flagged: false, locked: false },
      { id: 3, status: 'published', flagged: true, locked: false },
    ]
    const ran: number[] = []

    const resource = defineResource<Note>({
      name: 'posts',
      authorize: ({ ability, record }) => {
        if (ability === 'delete' && record && (record as Note).status !== 'draft') {
          return { allowed: false, message: 'Only drafts can be deleted' }
        }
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
        action<Note>('delete')
          .authorizationTooltip()
          .visible((note) => !note.flagged)
          .confirm({ heading: 'Delete?' })
          .run(async ({ record }) => {
            ran.push(record!.id)
            return { refresh: true }
          }),
      ],
    })

    const ctx = {} as HttpContext
    const can = canFor(resource, ctx)
    const access = accessFor(resource, ctx)
    const table = await buildTable(resource, {
      page: 1,
      perPage: 15,
      prefix: '/admin',
      can,
      access,
      http: ctx,
    })
    const registry = new DashkitRegistry()
    registry.register([resource])

    const expect = {
      1: 'allowed',
      2: 'disabled',
      3: 'hidden',
    } as const

    for (const record of records) {
      const direct = await resolveActionAccess(resource.actions!()[0], record, {
        http: ctx,
        can,
        access,
      })
      assert.equal(direct.state, expect[record.id as 1 | 2 | 3])

      const form = await buildForm(resource, {
        operation: 'edit',
        record,
        prefix: '/admin',
        can,
        access,
        http: ctx,
      })
      const row = table.rows.find((item) => item.id === record.id)!
      const onForm = form.meta.actions.some((spec) => spec.name === 'delete')
      const onRow = row.actions.includes('delete')
      const formReason = form.meta.disabledActions?.delete
      const rowReason = row.disabledActions?.delete

      if (direct.state === 'allowed') {
        assert.isTrue(onForm)
        assert.isTrue(onRow)
        assert.isUndefined(formReason)
        assert.isUndefined(rowReason)
        assert.notProperty(row, 'disabledActions')
      } else if (direct.state === 'disabled') {
        assert.isTrue(onForm)
        assert.isFalse(onRow)
        assert.equal(formReason, 'Only drafts can be deleted')
        assert.equal(rowReason, 'Only drafts can be deleted')
        assert.notInclude(row.actions, 'delete')
      } else {
        assert.isFalse(onForm)
        assert.isFalse(onRow)
        assert.isUndefined(formReason)
        assert.isUndefined(rowReason)
      }

      const state = { status: 0, message: '' }
      await handleAction(
        {
          params: { resource: 'posts', name: 'delete' },
          request: {
            input(key: string) {
              return key === 'recordId' ? record.id : undefined
            },
          },
          session: {
            flash(key: string, value: string) {
              if (key === 'error') state.message = value
            },
          },
          response: {
            notFound() {
              state.status = 404
              return this
            },
            badRequest() {
              state.status = 400
              return this
            },
            redirect() {
              return {
                toPath() {
                  state.status = 200
                },
                back() {
                  state.status = state.message ? 403 : 200
                },
              }
            },
          },
        } as unknown as HttpContext,
        registry
      )

      if (direct.state === 'allowed') {
        assert.equal(state.status, 200)
      } else {
        assert.equal(state.status, 403)
        assert.equal(state.message, 'Only drafts can be deleted')
      }
    }

    assert.deepEqual(ran, [1])
  })

  test('a disabled form action skips fill and emits a bare spec', async ({ assert }) => {
    let fills = 0
    const locked = { id: 1, title: 'Locked', locked: true }
    const open = { id: 2, title: 'Open', locked: false }

    const resource = defineResource({
      name: 'posts',
      authorize: ({ record }) => {
        if ((record as { locked: boolean } | undefined)?.locked) {
          return { allowed: false, message: 'Locked posts cannot be annotated' }
        }
        return true
      },
      source: {
        async list() {
          return { rows: [locked, open], total: 2, page: 1, perPage: 15 }
        },
        async find(id) {
          return [locked, open].find((row) => row.id === Number(id)) ?? null
        },
        async create() {
          throw new Error('unused')
        },
        async update() {
          throw new Error('unused')
        },
        async delete() {},
      },
      transformer: (row) => ({ title: row.title }),
      validator: vine.object({}),
      form: () => [],
      table: () => [],
      actions: () => [
        action('annotate')
          .label('Annotate')
          .authorizationTooltip()
          .confirm({ heading: 'Annotate?' })
          .form([field.text('note')])
          .fill(() => {
            fills += 1
            return { note: 'from the record' }
          })
          .run(async () => ({})),
      ],
    })

    const ctx = {} as HttpContext
    const denied = await buildForm(resource, {
      operation: 'edit',
      record: locked,
      prefix: '/admin',
      can: canFor(resource, ctx),
      access: accessFor(resource, ctx),
      http: ctx,
    })

    assert.equal(fills, 0)
    assert.deepEqual(denied.meta.actions, [
      {
        name: 'annotate',
        label: 'Annotate',
        color: 'default',
        url: '/admin/posts/actions/annotate',
      },
    ])
    assert.notProperty(denied.meta.actions[0], 'form')
    assert.notProperty(denied.meta.actions[0], 'confirm')
    assert.notProperty(denied.meta.actions[0], 'fill')
    assert.deepEqual(denied.meta.disabledActions, {
      annotate: 'Locked posts cannot be annotated',
    })

    const allowed = await buildForm(resource, {
      operation: 'edit',
      record: open,
      prefix: '/admin',
      can: canFor(resource, ctx),
      access: accessFor(resource, ctx),
      http: ctx,
    })

    assert.equal(fills, 1)
    const allowedForm = allowed.meta.actions[0].form
    assert.isArray(allowedForm)
    if (!Array.isArray(allowedForm)) return
    const filled = allowedForm[0]
    assert.equal(filled && 'value' in filled ? filled.value : undefined, 'from the record')
    assert.deepEqual(allowed.meta.actions[0].confirm, { heading: 'Annotate?' })
  })
})
