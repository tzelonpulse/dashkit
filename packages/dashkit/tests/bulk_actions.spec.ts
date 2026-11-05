import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { action, buildTable, column, defineResource, field, type DataSource } from '../src/index.ts'

const source = {
  async list() {
    return { rows: [], total: 0, page: 1, perPage: 15 }
  },
} as unknown as DataSource

test.group('bulk actions in table meta', () => {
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
