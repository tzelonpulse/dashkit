import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import {
  action,
  buildForm,
  buildTable,
  bouncerPolicy,
  column,
  defineResource,
  field,
  type DataSource,
} from '../src/index.ts'

interface PostRow {
  id: number
  title: string
  status: string
}

const source = {
  async list() {
    return {
      rows: [{ id: 1, title: 'One', status: 'draft' } as PostRow],
      total: 1,
      page: 1,
      perPage: 15,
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
} as unknown as DataSource<PostRow>

function makeResource() {
  return defineResource<PostRow>({
    name: 'posts',
    source,
    transformer: (post) => ({ title: post.title, status: post.status }),
    validator: vine.object({ title: vine.string() }),
    form: () => [field.text('title')],
    table: () => [column('title')],
    actions: () => [
      action<PostRow>('publish').run(async () => ({})),
      action<PostRow>('archive')
        .ability('update')
        .run(async () => ({})),
    ],
  })
}

test.group('authorization in schema builders', () => {
  test('buildForm computes abilities via can() and filters unauthorized actions', async ({
    assert,
  }) => {
    const asked: Array<[string, unknown]> = []
    const can = async (ability: string, record?: unknown) => {
      asked.push([ability, record])
      // deny delete + the publish action; allow update (archive maps to update)
      return ability !== 'delete' && ability !== 'publish'
    }

    const record: PostRow = { id: 1, title: 'One', status: 'draft' }
    const schema = await buildForm(makeResource(), {
      operation: 'edit',
      record,
      prefix: '/admin',
      can,
    })

    assert.deepEqual(schema.meta.abilities, { update: true, delete: false })
    // publish denied → filtered out; archive (ability: update) allowed → kept
    assert.deepEqual(
      schema.meta.actions.map((spec) => spec.name),
      ['archive']
    )
    // record-level checks received the record
    assert.deepInclude(asked, ['update', record])
    assert.deepInclude(asked, ['publish', record])
  })

  test('buildTable computes create ability via can()', async ({ assert }) => {
    const table = await buildTable(makeResource(), {
      page: 1,
      perPage: 15,
      prefix: '/admin',
      can: async (ability) => ability !== 'create',
    })

    assert.isFalse(table.meta.abilities.create)
  })

  test('without can() everything stays allowed (non-strict default)', async ({ assert }) => {
    const schema = await buildForm(makeResource(), {
      operation: 'edit',
      record: { id: 1, title: 'One', status: 'draft' },
      prefix: '/admin',
    })

    assert.deepEqual(schema.meta.abilities, { update: true, delete: true })
    assert.lengthOf(schema.meta.actions, 2)
  })
})

test.group('bouncerPolicy helper', () => {
  test('passes an explicit deny message and drops a plain false', async ({ assert }) => {
    class FakePolicy {}
    const calls: Array<{ ability: string; args: unknown[] }> = []
    const http = {
      bouncer: {
        with: (policy: unknown) => {
          assert.strictEqual(policy, FakePolicy)
          return {
            execute: async (ability: string, ...args: unknown[]) => {
              calls.push({ ability, args })
              // Bouncer's responseBuilder turns a plain `false` into
              // AuthorizationResponse(false) with no message. deny('…') sets message.
              if (ability === 'delete') return { authorized: false, message: 'Only drafts can be deleted' }
              if (ability === 'update') return { authorized: false }
              if (ability === 'archive') return { authorized: false, message: '' }
              return { authorized: true }
            },
          }
        },
      },
    }

    const authorize = bouncerPolicy(FakePolicy)
    const record = { id: 7 }

    assert.deepEqual(await authorize({ http: http as any, ability: 'view', record }), {
      allowed: true,
    })
    assert.deepEqual(await authorize({ http: http as any, ability: 'update', record }), {
      allowed: false,
    })
    assert.deepEqual(await authorize({ http: http as any, ability: 'delete', record }), {
      allowed: false,
      message: 'Only drafts can be deleted',
    })
    assert.deepEqual(await authorize({ http: http as any, ability: 'archive' }), {
      allowed: false,
    })

    assert.deepEqual(calls, [
      { ability: 'view', args: [record] },
      { ability: 'update', args: [record] },
      { ability: 'delete', args: [record] },
      { ability: 'archive', args: [] },
    ])
  })

  test('a host without ctx.bouncer denies (fail closed)', async ({ assert }) => {
    const authorize = bouncerPolicy(class {})
    assert.deepEqual(await authorize({ http: {} as any, ability: 'update' }), { allowed: false })
  })
})
