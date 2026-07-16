import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { buildForm, defineResource, field, type DataSource } from '../src/index.ts'

const visibilityOptions = [
  { value: 'public', label: 'Public' },
  { value: 'members', label: 'Members only' },
]
const tagOptions = [
  { value: 'news', label: 'News' },
  { value: 'tips', label: 'Tips' },
]

function makeResource() {
  return defineResource({
    name: 'posts',
    source: {} as DataSource,
    transformer: (record) => record as Record<string, unknown>,
    validator: vine.object({
      featured: vine.boolean(),
      visibility: vine.enum(['public', 'members']),
    }),
    form: () => [
      field.checkbox('allowComments').label('Allow comments'),
      field.toggle('featured'),
      field.radio('visibility').options(visibilityOptions),
      field.checkboxList('tags').options(tagOptions),
      field.hidden('internalRef'),
    ],
  })
}

test.group('simple field types', () => {
  test('checkbox, toggle, radio, checkbox-list and hidden build their nodes', async ({
    assert,
  }) => {
    const schema = await buildForm(makeResource(), {
      operation: 'edit',
      record: {
        id: 1,
        allowComments: true,
        featured: false,
        visibility: 'members',
        tags: ['news', 'tips'],
        internalRef: 'ref-42',
      },
      prefix: '/admin',
    })

    assert.deepEqual(schema.layout, [
      {
        type: 'checkbox',
        key: 'allowComments',
        label: 'Allow comments',
        value: true,
        visible: true,
        reactive: false,
      },
      {
        type: 'toggle',
        key: 'featured',
        label: 'Featured',
        value: false,
        visible: true,
        reactive: false,
        validation: { required: true },
      },
      {
        type: 'radio',
        key: 'visibility',
        label: 'Visibility',
        options: visibilityOptions,
        value: 'members',
        visible: true,
        reactive: false,
        validation: { required: true },
      },
      {
        type: 'checkbox-list',
        key: 'tags',
        label: 'Tags',
        options: tagOptions,
        value: ['news', 'tips'],
        visible: true,
        reactive: false,
      },
      {
        type: 'hidden',
        key: 'internalRef',
        label: 'Internal ref',
        value: 'ref-42',
        visible: true,
        reactive: false,
      },
    ])
  })
})
