import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import {
  buildTable,
  column,
  defineResource,
  filter,
  type DataSource,
  type ListParams,
} from '../src/index.ts'

const statusOptions = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
]

function makeResource(receivedParams: ListParams[]) {
  const source = {
    async list(params: ListParams) {
      receivedParams.push(params)
      return { rows: [], total: 0, page: params.page, perPage: params.perPage }
    },
  } as unknown as DataSource

  return defineResource({
    name: 'posts',
    source,
    transformer: (record) => record as Record<string, unknown>,
    validator: vine.object({}),
    form: () => [],
    table: () => [column('title')],
    filters: () => [filter.select('status').label('Status').options(statusOptions)],
  })
}

test.group('table filters', () => {
  test('buildTable emits FilterSpecs, echoes applied filters, passes them to the source', async ({
    assert,
  }) => {
    const received: ListParams[] = []

    const table = await buildTable(makeResource(received), {
      page: 1,
      perPage: 15,
      filters: { status: 'draft' },
      prefix: '/admin',
    })

    assert.deepEqual(table.meta.filters, [
      { key: 'status', label: 'Status', type: 'select', options: statusOptions },
    ])
    assert.deepEqual(table.filters, { status: 'draft' })
    assert.deepEqual(received[0].filters, { status: 'draft' })
  })

  test('applied keys not defined as filters are rejected (query params are user input)', async ({
    assert,
  }) => {
    const received: ListParams[] = []

    const table = await buildTable(makeResource(received), {
      page: 1,
      perPage: 15,
      filters: { status: 'draft', sneaky: 'DROP TABLE' },
      prefix: '/admin',
    })

    assert.deepEqual(table.filters, { status: 'draft' })
    assert.deepEqual(received[0].filters, { status: 'draft' })
  })

  test('no filters applied → empty echo, source receives none', async ({ assert }) => {
    const received: ListParams[] = []

    const table = await buildTable(makeResource(received), {
      page: 1,
      perPage: 15,
      prefix: '/admin',
    })

    assert.deepEqual(table.filters, {})
    assert.isUndefined(received[0].filters)
  })
})
