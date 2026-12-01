import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { defineResource, type DataSource } from '../src/index.ts'
import { resolvePerPage, type PerPageConfig } from '../src/pagination.ts'

const source = {
  async list() {
    return { rows: [], total: 0, page: 1, perPage: 15 }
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
} as DataSource<{ id: number }>

function resource(extra: { perPageOptions?: number[]; defaultPerPage?: number }) {
  return defineResource({
    name: 'posts',
    source,
    transformer: () => ({ title: 'x' }),
    validator: vine.object({}),
    form: () => [],
    ...extra,
  })
}

test.group('perPage configuration', () => {
  test('accepts ascending options and defaults to the first', ({ assert }) => {
    const defined = resource({ perPageOptions: [10, 25, 50] })
    assert.deepEqual(defined.perPageOptions, [10, 25, 50])
    assert.equal(defined.defaultPerPage, 10)

    const explicit = resource({ perPageOptions: [10, 25, 50], defaultPerPage: 25 })
    assert.equal(explicit.defaultPerPage, 25)
  })

  test('accepts a default without options when it is from 1 to 100', ({ assert }) => {
    const defined = resource({ defaultPerPage: 25 })
    assert.isUndefined(defined.perPageOptions)
    assert.equal(defined.defaultPerPage, 25)
  })

  test('rejects an empty options list', ({ assert }) => {
    assert.throws(
      () => resource({ perPageOptions: [] }),
      /defineResource\("posts"\): perPageOptions cannot be empty/
    )
  })

  test('rejects an option that is not an integer from 1 to 100', ({ assert }) => {
    for (const value of [0, -1, 1.5, 101]) {
      assert.throws(
        () => resource({ perPageOptions: [10, value] }),
        /defineResource\("posts"\): perPageOptions must be strictly ascending integers from 1 to 100/
      )
    }
  })

  test('rejects options that are not strictly ascending', ({ assert }) => {
    assert.throws(
      () => resource({ perPageOptions: [10, 10, 25] }),
      /strictly ascending integers from 1 to 100/
    )
    assert.throws(
      () => resource({ perPageOptions: [25, 10] }),
      /strictly ascending integers from 1 to 100/
    )
  })

  test('rejects a default that is not one of the options', ({ assert }) => {
    assert.throws(
      () => resource({ perPageOptions: [10, 25], defaultPerPage: 15 }),
      /defineResource\("posts"\): defaultPerPage 15 is not in perPageOptions/
    )
  })

  test('rejects a default without options outside 1 to 100', ({ assert }) => {
    assert.throws(
      () => resource({ defaultPerPage: 0 }),
      /defineResource\("posts"\): defaultPerPage must be an integer from 1 to 100/
    )
    assert.throws(
      () => resource({ defaultPerPage: 101 }),
      /defaultPerPage must be an integer from 1 to 100/
    )
  })
})

test.group('resolvePerPage', () => {
  test('falls back to the declared default and clamps a legacy integer', ({ assert }) => {
    const declared: PerPageConfig = { options: [10, 25, 50], defaultPerPage: 25 }
    const cases: Array<[unknown, PerPageConfig | undefined, number]> = [
      ['25', declared, 25],
      [25, declared, 25],
      ['7', declared, 25],
      ['-5', declared, 25],
      [-5, declared, 25],
      ['0', declared, 25],
      [0, declared, 25],
      ['2.5', declared, 25],
      [2.5, declared, 25],
      [['25', '50'], declared, 25],
      ['', declared, 25],
      ['1e3', declared, 25],
      ['010', declared, 10],
      [' 10', declared, 25],
      [undefined, declared, 25],
      ['500', undefined, 100],
      [500, undefined, 100],
      ['-5', undefined, 15],
      [-5, undefined, 15],
      ['2.5', undefined, 15],
      [2.5, undefined, 15],
      ['0', undefined, 15],
      ['', undefined, 15],
      [undefined, undefined, 15],
      ['5', undefined, 5],
      ['010', undefined, 10],
      [' 10', undefined, 15],
      [undefined, { defaultPerPage: 25 }, 25],
      ['7', { defaultPerPage: 25 }, 7],
      ['-5', { defaultPerPage: 25 }, 25],
    ]

    for (const [raw, config, expected] of cases) {
      assert.equal(resolvePerPage(raw, config), expected, `raw ${JSON.stringify(raw)}`)
    }
  })
})
