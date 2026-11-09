import { test } from '@japa/runner'
import type { LucidModel } from '@adonisjs/lucid/types/model'
import vine from '@vinejs/vine'
import {
  avg,
  buildTable,
  column,
  count,
  defineResource,
  LucidSource,
  sum,
  type AggregateParams,
  type DataSource,
} from '../src/index.ts'
import { readAggregate } from '../src/data_source/lucid_source.ts'

interface Row {
  id: number
  name: string
  stock: number
  price: number
}

function stubSource(aggregate?: DataSource<Row>['aggregate']) {
  const calls: AggregateParams[] = []
  const source: DataSource<Row> = {
    async list(params) {
      return {
        rows: [{ id: 1, name: 'A', stock: 2, price: 3 }],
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
    aggregate,
  }
  if (aggregate) {
    source.aggregate = async (params) => {
      calls.push(params)
      return aggregate(params)
    }
  }
  return { source, calls }
}

function resource(source: DataSource<Row>, table: () => ReturnType<typeof column>[]) {
  return defineResource({
    name: 'widgets',
    source,
    transformer: (row) => ({ name: row.name, stock: row.stock, price: row.price }),
    validator: vine.compile(vine.object({})),
    form: () => [],
    table,
  })
}

test.group('readAggregate', () => {
  test('a Postgres numeric string becomes a number', ({ assert }) => {
    assert.strictEqual(readAggregate('1234.5000', 'sum'), 1234.5)
    assert.strictEqual(readAggregate('1234.5000', 'avg'), 1234.5)
  })

  test('a zero string stays zero', ({ assert }) => {
    assert.strictEqual(readAggregate('0', 'sum'), 0)
    assert.strictEqual(readAggregate('0', 'count'), 0)
  })

  test('null is null for sum and avg, and 0 for count', ({ assert }) => {
    assert.isNull(readAggregate(null, 'sum'))
    assert.isNull(readAggregate(null, 'avg'))
    assert.strictEqual(readAggregate(null, 'count'), 0)
  })

  test('a non-numeric string throws', ({ assert }) => {
    assert.throws(() => readAggregate('abc', 'sum'), /not a number/)
  })
})

test.group('column summaries', () => {
  test('sum or avg on a text column throws', ({ assert }) => {
    const { source } = stubSource()
    assert.throws(
      () => resource(source, () => [column('name').summarize([sum()])]),
      /column\("name"\)\.sum\(\) needs a number or money column, not text/
    )
    assert.throws(
      () => resource(source, () => [column('name').summarize([avg()])]),
      /column\("name"\)\.avg\(\) needs a number or money column, not text/
    )
  })

  test('two summarizers of the same kind throw', ({ assert }) => {
    const { source } = stubSource()
    assert.throws(
      () => resource(source, () => [column('stock').number().summarize([sum(), sum().label('Again')])]),
      /column\("stock"\) has two sum\(\) summarizers/
    )
  })

  test('summarize on a state column throws', ({ assert }) => {
    const { source } = stubSource()
    assert.throws(
      () =>
        resource(source, () => [
          column('name')
            .state(() => 'shown')
            .summarize([count()]),
        ]),
      /column\("name"\)\.summarize\(\) cannot run on a \.state\(\) column/
    )
  })

  test('buildTable sends generated aliases and puts the source values on the columns', async ({
    assert,
  }) => {
    const { source, calls } = stubSource(async () => ({ a0: 2, a1: 4, a2: 9 }))
    const table = await buildTable(
      resource(source, () => [
        column('name').summarize([count().label('Items')]),
        column('stock').number().summarize([sum()]),
        column('price').money('USD').summarize([avg()]),
      ]),
      { page: 2, perPage: 10, sort: { key: 'name', dir: 'desc' }, search: 'alp', prefix: '/admin' }
    )

    assert.deepEqual(calls, [
      {
        search: 'alp',
        aggregates: [
          { alias: 'a0', fn: 'count', column: 'name' },
          { alias: 'a1', fn: 'sum', column: 'stock' },
          { alias: 'a2', fn: 'avg', column: 'price' },
        ],
      },
    ])
    assert.deepEqual(table.summaries, {
      name: [{ kind: 'count', label: 'Items', value: 2 }],
      stock: [{ kind: 'sum', label: 'Sum', value: 4 }],
      price: [{ kind: 'avg', label: 'Average', value: 9 }],
    })
  })

  test('a source without aggregate omits summaries', async ({ assert }) => {
    const { source } = stubSource()
    const table = await buildTable(
      resource(source, () => [column('stock').number().summarize([sum()])]),
      { page: 1, perPage: 15, prefix: '/admin' }
    )
    assert.notProperty(table, 'summaries')
    assert.equal(table.rows.length, 1)
  })

  test('a failing aggregate fails the table build', async ({ assert }) => {
    const { source } = stubSource(async () => {
      throw new Error('aggregate failed')
    })
    await assert.rejects(
      () =>
        buildTable(resource(source, () => [column('stock').number().summarize([sum()])]), {
          page: 1,
          perPage: 15,
          prefix: '/admin',
        }),
      /aggregate failed/
    )
  })

  test('LucidSource maps a model column and throws for an unknown one', ({ assert }) => {
    const source = new LucidSource({
      name: 'Widget',
      $hasColumn(name: string) {
        return name === 'price'
      },
      $getColumn(name: string) {
        return name === 'price' ? { columnName: 'unit_price' } : undefined
      },
    } as unknown as LucidModel)

    assert.equal(source.columnName('price'), 'unit_price')
    assert.throws(
      () => source.columnName('stock'),
      /LucidSource: "Widget" has no column "stock"/
    )
    assert.throws(
      () =>
        defineResource({
          name: 'widgets',
          source,
          transformer: () => ({}),
          validator: vine.compile(vine.object({})),
          form: () => [],
          table: () => [column('stock').number().summarize([sum()])],
        }),
      /LucidSource: "Widget" has no column "stock"/
    )
  })
})
