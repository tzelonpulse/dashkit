import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import {
  action,
  buildForm,
  buildTable,
  defineResource,
  field,
  type DataSource,
} from '../src/index.ts'
interface PostRow {
  id: number
  title: string
  authorId: number | null
}

const source = {
  async list() {
    return { rows: [] as PostRow[], total: 0, page: 1, perPage: 15 }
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
  async optionLabel() {
    return 'Jordan Vaz'
  },
} as unknown as DataSource<PostRow>

function makeResource() {
  return defineResource<PostRow>({
    name: 'posts',
    source,
    transformer: (post) => ({ title: post.title, authorId: post.authorId }),
    validator: vine.compile(vine.object({ title: vine.string() })),
    form: () => [field.text('title')],
    table: () => [],
    actions: () => [
      action('delete')
        .label('Delete')
        .color('danger')
        .confirm({ heading: 'Delete post?', body: 'This cannot be undone.', submit: 'Delete' })
        .run(async () => ({ refresh: true })),
      action('changeAuthor')
        .label('Change author')
        .form([field.relation('authorId').label('New author').searchable()])
        .fill(({ record }) => ({ authorId: (record as PostRow).authorId }))
        .validate(vine.compile(vine.object({ authorId: vine.number() })))
        .run(async () => ({})),
    ],
  })
}

test.group('actions in schema meta', () => {
  test('buildForm emits ActionSpecs — confirm passthrough, form built with fill values', async ({
    assert,
  }) => {
    const schema = await buildForm(makeResource(), {
      operation: 'edit',
      record: { id: 42, title: 'Hello', authorId: 7 },
      prefix: '/admin',
    })

    assert.deepEqual(schema.meta.actions, [
      {
        name: 'delete',
        label: 'Delete',
        color: 'danger',
        url: '/admin/posts/actions/delete',
        confirm: { heading: 'Delete post?', body: 'This cannot be undone.', submit: 'Delete' },
      },
      {
        name: 'changeAuthor',
        label: 'Change author',
        color: 'default',
        url: '/admin/posts/actions/changeAuthor',
        form: [
          {
            type: 'relation-select',
            key: 'authorId',
            label: 'New author',
            value: 7,
            valueLabel: 'Jordan Vaz',
            multiple: false,
            searchable: true,
            source: { endpoint: '/admin/posts/rel/authorId', minChars: 1, debounceMs: 250 },
            visible: true,
            reactive: false,
            validation: { required: true },
          },
        ],
      },
    ])
  })

  test('buildTable emits a lazy form action and does not fill, load options, or derive hints', async ({
    assert,
  }) => {
    let fills = 0
    let optionLoads = 0
    let labelLoads = 0
    let hints = 0
    const hintValidator = {
      async validate() {
        return {}
      },
      toJSONSchema() {
        hints += 1
        return { properties: { authorId: {} }, required: ['authorId'] }
      },
    }
    const rows: PostRow[] = [{ id: 42, title: 'Hello', authorId: 7 }]
    const watched = {
      async list() {
        return { rows, total: rows.length, page: 1, perPage: 15 }
      },
      async find() {
        throw new Error('table build must not find a record to fill a form')
      },
      async create() {
        throw new Error('unused')
      },
      async update() {
        throw new Error('unused')
      },
      async delete() {},
      async options() {
        optionLoads += 1
        return []
      },
      async optionLabel() {
        labelLoads += 1
        return 'Jordan Vaz'
      },
    } as unknown as DataSource<PostRow>

    const resource = defineResource<PostRow>({
      name: 'posts',
      source: watched,
      transformer: (post) => ({ title: post.title, authorId: post.authorId }),
      validator: vine.compile(vine.object({ title: vine.string() })),
      form: () => [field.text('title')],
      table: () => [],
      actions: () => [
        action('delete')
          .label('Delete')
          .color('danger')
          .confirm({ heading: 'Delete post?' })
          .run(async () => ({})),
        action('changeAuthor')
          .label('Change author')
          .form([field.relation('authorId').label('New author').searchable()])
          .fill(() => {
            fills += 1
            return { authorId: 7 }
          })
          .validate(hintValidator)
          .run(async () => ({})),
      ],
    })

    const table = await buildTable(resource, { page: 1, perPage: 15, prefix: '/admin' })

    assert.equal(fills, 0)
    assert.equal(optionLoads, 0)
    assert.equal(labelLoads, 0)
    assert.equal(hints, 0)
    assert.deepEqual(
      table.meta.actions.map((spec) => spec.name),
      ['delete', 'changeAuthor']
    )
    assert.deepEqual(table.meta.actions[1], {
      name: 'changeAuthor',
      label: 'Change author',
      color: 'default',
      url: '/admin/posts/actions/changeAuthor',
      form: 'lazy',
      formUrl: '/admin/posts/actions/changeAuthor/form',
    })
    assert.deepEqual(table.rows[0].actions, ['delete', 'changeAuthor'])
  })

  test('a disabled row keeps the shared lazy spec and does not fill', async ({ assert }) => {
    let fills = 0
    const open = { id: 1, title: 'Open', authorId: 7, locked: false }
    const locked = { id: 2, title: 'Locked', authorId: 8, locked: true }
    const watched = {
      async list() {
        return { rows: [open, locked], total: 2, page: 1, perPage: 15 }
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
      async optionLabel() {
        fills += 1
        return 'Jordan Vaz'
      },
    } as unknown as DataSource<typeof open>

    const resource = defineResource({
      name: 'posts',
      source: watched,
      transformer: (row: { title: string }) => ({ title: row.title }),
      validator: vine.object({}),
      form: () => [],
      table: () => [],
      actions: () => [
        action('annotate')
          .label('Annotate')
          .authorizationTooltip()
          .form([field.text('note')])
          .fill(() => {
            fills += 1
            return { note: 'from the record' }
          })
          .run(async () => ({})),
      ],
    })

    const table = await buildTable(resource, {
      page: 1,
      perPage: 15,
      prefix: '/admin',
      access: async (ability, record) => {
        if (ability === 'annotate' && (record as { locked?: boolean } | undefined)?.locked) {
          return { allowed: false, message: 'Locked posts cannot be annotated' }
        }
        return { allowed: true }
      },
    })

    assert.equal(fills, 0)
    assert.equal(table.meta.actions[0].form, 'lazy')
    assert.equal(table.meta.actions[0].formUrl, '/admin/posts/actions/annotate/form')
    assert.notProperty(table.meta.actions[0], 'confirm')
    assert.deepEqual(table.rows[0].actions, ['annotate'])
    assert.deepEqual(table.rows[1].actions, [])
    assert.deepEqual(table.rows[1].disabledActions, {
      annotate: 'Locked posts cannot be annotated',
    })
  })
})
