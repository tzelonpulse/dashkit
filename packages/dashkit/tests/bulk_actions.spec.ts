import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { action, buildTable, column, defineResource, field, type DataSource } from '../src/index.ts'

const source = {
  async list() {
    return { rows: [], total: 0, page: 1, perPage: 15 }
  },
} as unknown as DataSource

function makeResource() {
  return defineResource({
    name: 'posts',
    source,
    transformer: (record) => record as Record<string, unknown>,
    validator: vine.object({}),
    form: () => [],
    table: () => [column('title')],
    actions: () => [
      // row action (non-bulk)
      action('delete')
        .color('danger')
        .confirm({ heading: 'Delete post?' })
        .run(async () => ({})),
      // bulk action
      action('bulkDelete')
        .label('Delete selected')
        .color('danger')
        .bulk()
        .ability('delete')
        .confirm({ heading: 'Delete selected posts?' })
        .run(async () => ({})),
    ],
  })
}

test.group('bulk actions in table meta', () => {
  test('bulk actions land in meta.bulkActions with the bulk flag; row actions stay in meta.actions', async ({
    assert,
  }) => {
    const table = await buildTable(makeResource(), { page: 1, perPage: 15, prefix: '/admin' })

    assert.deepEqual(
      table.meta.actions.map((spec) => spec.name),
      ['delete']
    )
    assert.deepEqual(table.meta.bulkActions, [
      {
        name: 'bulkDelete',
        label: 'Delete selected',
        color: 'danger',
        url: '/admin/posts/actions/bulkDelete',
        confirm: { heading: 'Delete selected posts?' },
        bulk: true,
      },
    ])
  })

  test('a bulk action with a form is left out of the table', async ({ assert }) => {
    let fills = 0
    const resource = defineResource({
      name: 'posts',
      source,
      transformer: (record) => record as Record<string, unknown>,
      validator: vine.object({}),
      form: () => [],
      table: () => [column('title')],
      actions: () => [
        action('bulkRetitle')
          .label('Retitle selected')
          .bulk()
          .form([field.text('title')])
          .fill(() => {
            fills += 1
            return { title: 'Next' }
          })
          .run(async () => ({})),
      ],
    })

    const table = await buildTable(resource, { page: 1, perPage: 15, prefix: '/admin' })

    assert.equal(fills, 0)
    assert.deepEqual(table.meta.actions, [])
    assert.deepEqual(table.meta.bulkActions, [])
  })
})
