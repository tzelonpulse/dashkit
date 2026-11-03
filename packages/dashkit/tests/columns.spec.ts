import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { buildTable, column, defineResource, type DataSource } from '../src/index.ts'

test.group('column kinds', () => {
  test('kind setters are exclusive and the last call wins', async ({ assert }) => {
    const def = column('x').label('X').sortable().badge({ colors: { a: 'gray' } }).money('USD')

    assert.equal(def.kind, 'money')
    assert.deepEqual(def.format, { currency: 'USD' })
    assert.equal(def.labelText, 'X')
    assert.isTrue(def.isSortable)

    const source: DataSource<{ id: number; x: number }> = {
      async list(params) {
        return {
          rows: [{ id: 1, x: 5 }],
          total: 1,
          page: params.page,
          perPage: params.perPage,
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
    }

    const table = await buildTable(
      defineResource({
        name: 'widgets',
        source,
        transformer: (row) => ({ x: row.x }),
        validator: vine.compile(vine.object({})),
        form: () => [],
        table: () => [def],
      }),
      { page: 1, perPage: 15, prefix: '/admin' }
    )

    assert.deepEqual(table.columns, [
      { key: 'x', label: 'X', sortable: true, kind: 'money', format: { currency: 'USD' } },
    ])
  })

  test('an icon name outside the allow-list fails when the column is defined', ({ assert }) => {
    assert.throws(
      () => column('visibility').icon({ map: { public: 'not-an-icon' as 'globe' } }),
      /Unknown icon "not-an-icon" for value "public". Icons must be on the allow-list:/
    )

    const allowed = column('visibility').icon({ map: { public: 'globe' } })
    assert.equal(allowed.kind, 'icon')
    assert.deepEqual(allowed.format, { map: { public: 'globe' } })
  })
})
