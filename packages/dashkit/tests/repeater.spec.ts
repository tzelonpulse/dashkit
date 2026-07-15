import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { buildForm, defineResource, field, repeater, type DataSource } from '../src/index.ts'

interface PostRow {
  id: number
  blocks: Array<{ type: string; heading: string; body: string | null }>
}

const typeOptions = [
  { value: 'quote', label: 'Quote' },
  { value: 'image', label: 'Image' },
  { value: 'text', label: 'Text' },
]

function makeResource() {
  return defineResource<PostRow>({
    name: 'posts',
    source: {} as DataSource<PostRow>,
    transformer: (post) => ({ blocks: post.blocks }),
    validator: vine.object({
      blocks: vine
        .array(
          vine.object({
            type: vine.enum(['quote', 'image', 'text']),
            heading: vine.string().trim().minLength(1),
            body: vine.string().nullable().optional(),
          })
        )
        .maxLength(20),
    }),
    form: () => [
      repeater('blocks', [
        field.select('type').options(typeOptions),
        field.text('heading'),
        field.textarea('body'),
      ])
        .label('Content blocks')
        .min(0)
        .max(20)
        .reorderable()
        .itemLabel('heading', 'Block'),
    ],
  })
}

test.group('repeater node', () => {
  test('builds the template with relative keys and the value as a clean indexed array', async ({
    assert,
  }) => {
    const record: PostRow = {
      id: 42,
      blocks: [
        { type: 'quote', heading: 'Intro', body: 'Hello' },
        { type: 'image', heading: 'Hero', body: null },
      ],
    }

    const schema = await buildForm(makeResource(), {
      operation: 'edit',
      record,
      prefix: '/admin',
    })

    assert.deepEqual(schema.layout[0], {
      type: 'repeater',
      key: 'blocks',
      label: 'Content blocks',
      min: 0,
      max: 20,
      reorderable: true,
      itemLabel: { field: 'heading', fallback: 'Block' },
      template: [
        {
          type: 'select',
          key: 'type',
          label: 'Type',
          options: typeOptions,
          value: null,
          visible: true,
          reactive: false,
          validation: { required: true },
        },
        {
          type: 'text',
          key: 'heading',
          label: 'Heading',
          value: null,
          visible: true,
          reactive: false,
          validation: { required: true, minLength: 1 },
        },
        {
          type: 'textarea',
          key: 'body',
          label: 'Body',
          value: null,
          visible: true,
          reactive: false,
        },
      ],
      // NO synthetic keys — row identity is a client rendering concern
      value: [
        { type: 'quote', heading: 'Intro', body: 'Hello' },
        { type: 'image', heading: 'Hero', body: null },
      ],
      visible: true,
      reactive: false,
    })
  })
})
