import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { buildForm, defineResource, field, section, type DataSource } from '../src/index.ts'

interface PostRow {
  id: number
  title: string
  body: string | null
  status: 'draft' | 'published'
  publishedAt: string | null
  secret: string
}

const postValidator = vine.compile(
  vine.object({
    title: vine.string().maxLength(255),
    body: vine.string().optional(),
    status: vine.enum(['draft', 'published']),
    published_at: vine.date().nullable(),
  })
)

const statusOptions = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
]

function makePostResource() {
  return defineResource<PostRow>({
    name: 'posts',
    // buildForm never touches the source — a bare stub keeps this a unit test
    source: {} as DataSource<PostRow>,
    transformer: (post) => ({
      title: post.title,
      body: post.body,
      status: post.status,
      published_at: post.publishedAt,
    }),
    validator: postValidator,
    form: () => [
      section('Content', { columns: 2 }, [
        field.text('title').span(2),
        field.textarea('body'),
        field.select('status').options(statusOptions).reactive(),
        field
          .datetime('published_at')
          .label('Publish at')
          .visibleWhen((get) => get('status') === 'published'),
      ]),
    ],
  })
}

const record: PostRow = {
  id: 42,
  title: 'Hello',
  body: 'World',
  status: 'draft',
  publishedAt: null,
  secret: 'not-for-the-client',
}

test.group('buildForm', () => {
  test('relation-select: pre-resolves valueLabel and points at the rel endpoint', async ({
    assert,
  }) => {
    const authors = new Map<number, string>([[7, 'Jordan Vaz']])
    const source = {
      async options(field: string, query: string) {
        return [{ value: 7, label: `match:${field}:${query}` }]
      },
      async optionLabel(field: string, value: unknown) {
        return field === 'authorId' ? (authors.get(value as number) ?? null) : null
      },
    } as unknown as DataSource<{ id: number; authorId: number | null }>

    const resource = defineResource<{ id: number; authorId: number | null }>({
      name: 'posts',
      source,
      transformer: (post) => ({ authorId: post.authorId }),
      validator: vine.compile(vine.object({ authorId: vine.number() })),
      form: () => [field.relation('authorId').label('Author').searchable()],
    })

    const schema = await buildForm(resource, {
      operation: 'edit',
      record: { id: 42, authorId: 7 },
      prefix: '/admin',
    })

    assert.deepEqual(schema.layout[0], {
      type: 'relation-select',
      key: 'authorId',
      label: 'Author',
      value: 7,
      valueLabel: 'Jordan Vaz',
      multiple: false,
      searchable: true,
      source: { endpoint: '/admin/posts/rel/authorId', minChars: 1, debounceMs: 250 },
      visible: true,
      reactive: false,
      validation: { required: true },
    })
  })

  test('reactive reload: current input overrides record values when evaluating visibility', async ({
    assert,
  }) => {
    const schema = await buildForm(makePostResource(), {
      operation: 'edit',
      record,
      input: { title: 'Hello', body: 'World', status: 'published', published_at: null },
      prefix: '/admin',
    })

    const sectionNode = schema.layout[0]
    assert.equal(sectionNode.type, 'section')
    const children = (sectionNode as { children: Array<{ key: string; visible: boolean }> })
      .children
    const publishedAt = children.find((child) => child.key === 'published_at')

    assert.equal(publishedAt?.visible, true)
  })

  test('create operation: null values, POST submit url, no record', async ({ assert }) => {
    const schema = await buildForm(makePostResource(), {
      operation: 'create',
      prefix: '/admin',
    })

    assert.isNull(schema.record)
    assert.deepEqual(schema.meta.submit, { method: 'post', url: '/admin/posts' })

    const children = (schema.layout[0] as { children: Array<{ key: string; value: unknown }> })
      .children
    assert.deepEqual(
      children.map((child) => child.value),
      [null, null, null, null]
    )
  })

  test('builds the edit FormSchema from resource definition, record and validator', async ({
    assert,
  }) => {
    const schema = await buildForm(makePostResource(), {
      operation: 'edit',
      record,
      prefix: '/admin',
    })

    assert.deepEqual(schema, {
      resource: 'posts',
      operation: 'edit',
      record: { id: 42 },
      layout: [
        {
          type: 'section',
          key: 'content',
          label: 'Content',
          columns: 2,
          children: [
            {
              type: 'text',
              key: 'title',
              label: 'Title',
              span: 2,
              value: 'Hello',
              visible: true,
              reactive: false,
              validation: { required: true, maxLength: 255 },
            },
            {
              type: 'textarea',
              key: 'body',
              label: 'Body',
              value: 'World',
              visible: true,
              reactive: false,
            },
            {
              type: 'select',
              key: 'status',
              label: 'Status',
              options: statusOptions,
              value: 'draft',
              visible: true,
              reactive: true,
              validation: { required: true },
            },
            {
              type: 'datetime',
              key: 'published_at',
              label: 'Publish at',
              value: null,
              visible: false,
              reactive: false,
            },
          ],
        },
      ],
      meta: {
        submit: { method: 'put', url: '/admin/posts/42' },
        reloadOn: ['status'],
        abilities: { update: true, delete: true },
        actions: [],
      },
    })
  })
})
