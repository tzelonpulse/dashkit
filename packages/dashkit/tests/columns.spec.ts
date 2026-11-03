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

  test('money and number reject a bad currency, locale, or decimals when defined', ({
    assert,
  }) => {
    assert.throws(
      () => column('price').money('usd1'),
      /column\("price"\)\.money\(\) has an invalid currency "usd1"/
    )
    assert.throws(
      () => column('price').money('USD', { locale: 'en_US' }),
      /column\("price"\)\.money\(\) has an invalid locale "en_US"/
    )
    assert.throws(
      () => column('stock').number({ locale: 'en_US' }),
      /column\("stock"\)\.number\(\) has an invalid locale "en_US"/
    )
    assert.throws(
      () => column('stock').number({ decimals: -1 }),
      /column\("stock"\)\.number\(\) has invalid decimals -1/
    )

    const unchanged = column('price').badge()
    assert.throws(() => unchanged.money('usd1'), /invalid currency "usd1"/)
    assert.equal(unchanged.kind, 'badge')
    assert.isUndefined(unchanged.format)
  })

  test('badge and icon colors accept a hex and reject an unknown color', ({ assert }) => {
    const badge = column('status').badge({
      colors: { draft: 'gray', archived: '#7c3aed' },
    })
    assert.deepEqual(badge.format, { colors: { draft: 'gray', archived: '#7c3aed' } })

    const icon = column('visibility').icon({
      map: { public: 'globe' },
      colors: { public: '#abc' },
    })
    assert.deepEqual(icon.format, { map: { public: 'globe' }, colors: { public: '#abc' } })

    const unchanged = column('status').badge()
    assert.throws(
      () => unchanged.badge({ colors: { archived: '#ggg' as '#000' } }),
      /column\("status"\)\.badge\(\) has an invalid color "#ggg" for value "archived"/
    )
    assert.equal(unchanged.kind, 'badge')
    assert.isUndefined(unchanged.format)

    assert.throws(
      () =>
        column('visibility').icon({
          map: { public: 'globe' },
          colors: { public: 'purple' as 'gray' },
        }),
      /column\("visibility"\)\.icon\(\) has an invalid color "purple"/
    )
  })

  test('icon() stores any lucide icon name and rejects an unknown one', ({ assert }) => {
    const def = column('visibility').icon({
      map: { public: 'zoom-in', private: 'lock' },
    })
    assert.equal(def.kind, 'icon')
    assert.deepEqual(def.format, { map: { public: 'zoom-in', private: 'lock' } })

    assert.throws(
      () => column('visibility').icon({ map: { public: 'not-an-icon' as 'globe' } }),
      /column\("visibility"\)\.icon\(\) has an unknown icon "not-an-icon" for value "public"/
    )

    const unchanged = column('visibility').badge()
    assert.throws(
      () => unchanged.icon({ map: { public: 'not-an-icon' as 'globe' } }),
      /unknown icon "not-an-icon"/
    )
    assert.equal(unchanged.kind, 'badge')
    assert.isUndefined(unchanged.format)
  })
})
