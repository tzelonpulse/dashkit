import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import {
  columnVisibility,
  columnVisibilityKey,
  nextStoredColumnChoices,
  type VisibilityColumn,
} from '../src/shared/column_visibility.ts'
import { buildTable, column, defineResource, type DataSource } from '../src/index.ts'

const columns: VisibilityColumn[] = [
  { key: 'title' },
  { key: 'price', toggleable: { hiddenByDefault: false } },
  { key: 'sku', toggleable: { hiddenByDefault: true } },
]

test.group('column visibility store', () => {
  test('defaults show toggleable columns unless hiddenByDefault, and the key is per resource', ({
    assert,
  }) => {
    assert.equal(columnVisibilityKey('/admin', 'posts'), 'dashkit:/admin:posts:columns')
    assert.deepEqual(columnVisibility(columns, null), { price: true, sku: false })

    // A choice is stored for that column only. sku is still absent, so a
    // later hiddenByDefault keeps it hidden.
    const stored = nextStoredColumnChoices(null, columns, 'price', false)
    assert.deepEqual(JSON.parse(stored!), { price: false })
    assert.deepEqual(columnVisibility(columns, stored), { price: false, sku: false })

    const shown = nextStoredColumnChoices(stored, columns, 'sku', true)
    assert.deepEqual(JSON.parse(shown!), { price: false, sku: true })
    assert.deepEqual(columnVisibility(columns, shown), { price: false, sku: true })
  })

  test('a corrupt stored value falls back to the defaults', ({ assert }) => {
    for (const raw of ['{', '[]', 'null', '{"price":"no"}', '42']) {
      assert.deepEqual(columnVisibility(columns, raw), { price: true, sku: false })
    }

    const recovered = nextStoredColumnChoices('{', columns, 'price', false)
    assert.deepEqual(JSON.parse(recovered!), { price: false })
  })

  test('an unknown key is ignored and a missing column keeps its default', ({ assert }) => {
    assert.deepEqual(columnVisibility(columns, '{"retired":false,"price":false}'), {
      price: false,
      sku: false,
    })
  })

  test('a non-toggleable column is ignored and cannot be stored', ({ assert }) => {
    assert.deepEqual(columnVisibility(columns, '{"title":false,"price":true}'), {
      price: true,
      sku: false,
    })
    assert.isNull(nextStoredColumnChoices('{"price":false}', columns, 'title', false))
    assert.deepEqual(columnVisibility(columns, '{"price":false}'), { price: false, sku: false })
  })
})

test.group('column().toggleable()', () => {
  test('toggleable copies hiddenByDefault onto the column and omits it otherwise', async ({
    assert,
  }) => {
    const source: DataSource<{ id: number; title: string; price: string; sku: string }> = {
      async list(params) {
        return {
          rows: [{ id: 1, title: 'Widget', price: '5', sku: 'A' }],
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
        transformer: (row) => ({ title: row.title, price: row.price, sku: row.sku }),
        validator: vine.compile(vine.object({})),
        form: () => [],
        table: () => [
          column('title'),
          column('price').toggleable(),
          column('sku').toggleable({ hiddenByDefault: true }),
        ],
      }),
      { page: 1, perPage: 15, prefix: '/admin' }
    )

    assert.deepEqual(table.columns, [
      { key: 'title', label: 'Title', sortable: false, kind: 'text' },
      {
        key: 'price',
        label: 'Price',
        sortable: false,
        kind: 'text',
        toggleable: { hiddenByDefault: false },
      },
      {
        key: 'sku',
        label: 'Sku',
        sortable: false,
        kind: 'text',
        toggleable: { hiddenByDefault: true },
      },
    ])
    assert.equal(table.meta.prefix, '/admin')
  })
})
