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

  test('buildTable emits only confirm-style actions (no per-record form to fill)', async ({
    assert,
  }) => {
    const table = await buildTable(makeResource(), { page: 1, perPage: 15, prefix: '/admin' })

    assert.deepEqual(
      table.meta.actions.map((spec) => spec.name),
      ['delete']
    )
    assert.equal(table.meta.actions[0].url, '/admin/posts/actions/delete')
  })
})
