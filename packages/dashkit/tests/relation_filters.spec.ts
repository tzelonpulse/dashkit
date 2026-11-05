import type { LucidModel } from '@adonisjs/lucid/types/model'
import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import {
  ApiSource,
  EMPTY_RELATION_TOKEN,
  LucidSource,
  ScopedSource,
  MULTI_SELECT_VALUE_CAP,
  buildTable,
  column,
  defineResource,
  filter,
  parseFilterInput,
  type DataSource,
  type FilterValue,
  type ListParams,
} from '../src/index.ts'
import { deferred } from './helpers/deferred.ts'

const base = {
  name: 'posts',
  transformer: (record: Record<string, unknown>) => record,
  validator: vine.object({}),
  form: () => [],
  table: () => [column('title')],
}

function relationSource(overrides: Partial<DataSource> = {}): DataSource {
  return {
    hasRelation: (key: string) => key === 'authorId' || key === 'sku',
    relationKeyType: (key: string) => (key === 'sku' ? 'string' : 'integer'),
    async list() {
      return { rows: [], total: 0, page: 1, perPage: 15 }
    },
    async find() {
      return null
    },
    async create(input) {
      return input
    },
    async update(_id, input) {
      return input
    },
    async delete() {},
    ...overrides,
  } as DataSource
}

test.group('parseFilterInput relation values', () => {
  test('keeps integer ids and _none, and drops a non-integer id', ({ assert }) => {
    const multiple = [filter.relation('authorId').multiple().emptyOption('No author')]
    const parsed = parseFilterInput(multiple, {
      authorId: ['abc', '7', '7', '7.5', '-1', EMPTY_RELATION_TOKEN, '8'],
    })

    assert.deepEqual(parsed.values, { authorId: ['7', EMPTY_RELATION_TOKEN, '8'] })
    assert.deepEqual(parsed.echo, { authorId: ['7', EMPTY_RELATION_TOKEN, '8'] })
    assert.isFunction(parsed.filterQueries?.authorId)

    assert.deepEqual(parseFilterInput(multiple, { authorId: 'abc' }).echo, {})
    assert.deepEqual(parseFilterInput(multiple, { authorId: 'abc' }).values, {})

    const single = parseFilterInput([filter.relation('authorId')], { authorId: ['9', '4'] })
    assert.equal(single.echo.authorId, '9')

    assert.deepEqual(
      parseFilterInput([filter.relation('authorId')], { authorId: EMPTY_RELATION_TOKEN }).values,
      {}
    )
  })

  test('caps a relation multi-select at 50', ({ assert }) => {
    const ids = Array.from({ length: MULTI_SELECT_VALUE_CAP + 5 }, (_, index) => String(index + 1))
    const parsed = parseFilterInput([filter.relation('authorId').multiple()], { authorId: ids })
    const values = parsed.values.authorId as string[]
    assert.lengthOf(values, MULTI_SELECT_VALUE_CAP)
    assert.equal(values[0], '1')
    assert.equal(values[MULTI_SELECT_VALUE_CAP - 1], String(MULTI_SELECT_VALUE_CAP))
  })
})

test.group('resolveRelationFilters', () => {
  test('calls optionLabels once with every id and drops the ones it omits', async ({ assert }) => {
    const labelCalls: Array<{ values: string[]; scoped: boolean }> = []
    const received: ListParams[] = []
    const bothStarted = deferred()
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    let started = 0
    const events: string[] = []

    const source = relationSource({
      supportsLookupCallbacks: true,
      async optionLabels(_field, values, opts) {
        if (++started === 2) bothStarted.resolve()
        events.push('labels-start')
        labelCalls.push({ values: [...values], scoped: Boolean(opts?.scope) })
        await gate
        events.push('labels-end')
        const labels = new Map<string, string>()
        for (const id of values) {
          if (id === '999') continue
          labels.set(id, `User ${id}`)
        }
        return labels
      },
      async options() {
        if (++started === 2) bothStarted.resolve()
        events.push('preload-start')
        await gate
        events.push('preload-end')
        return [{ value: 1, label: 'User 1' }]
      },
      async list(params) {
        events.push('list')
        received.push(params)
        return { rows: [], total: 0, page: params.page, perPage: params.perPage }
      },
    })

    const resource = defineResource({
      ...base,
      source,
      filters: () => [
        filter
          .relation('authorId')
          .multiple()
          .preload()
          .optionsQuery(() => {}),
      ],
    })

    const pending = buildTable(resource, {
      page: 1,
      perPage: 15,
      filters: { authorId: ['1', '2', '999'] },
      prefix: '/admin',
    })

    await bothStarted.promise
    assert.equal(started, 2)
    release()

    const table = await pending
    assert.deepEqual(labelCalls, [{ values: ['1', '2', '999'], scoped: true }])
    assert.deepEqual(table.filters, { authorId: ['1', '2'] })
    assert.deepEqual(received[0].filters, { authorId: ['1', '2'] })
    assert.isFunction(received[0].filterQueries?.authorId)

    const spec = table.meta.filters[0]
    assert.equal(spec.type, 'relation')
    if (spec.type !== 'relation') return
    assert.deepEqual(spec.selectedLabels, { '1': 'User 1', '2': 'User 2' })
    assert.deepEqual(spec.options, [{ value: 1, label: 'User 1' }])
    assert.isTrue(spec.preload)
    assert.equal(spec.optionsUrl, '/admin/posts/filter-rel/authorId')
    assert.isTrue(events.indexOf('list') > events.indexOf('labels-end'))
    assert.isTrue(events.indexOf('list') > events.indexOf('preload-end'))
    assert.isTrue(events.indexOf('preload-start') < events.indexOf('labels-end'))
    assert.isTrue(events.indexOf('labels-start') < events.indexOf('preload-end'))
  }).timeout(500)

  test('a source without optionLabels keeps the id and ships no label', async ({ assert }) => {
    const received: ListParams[] = []
    const source = relationSource({
      async list(params) {
        received.push(params)
        return { rows: [], total: 0, page: params.page, perPage: params.perPage }
      },
    })

    const table = await buildTable(
      defineResource({
        ...base,
        source,
        filters: () => [filter.relation('authorId')],
      }),
      { page: 1, perPage: 15, filters: { authorId: '42' }, prefix: '/admin' }
    )

    assert.equal(table.filters.authorId, '42')
    const spec = table.meta.filters[0]
    assert.equal(spec.type, 'relation')
    if (spec.type !== 'relation') return
    assert.deepEqual(spec.selectedLabels, {})
    assert.deepEqual(received[0].filters, { authorId: '42' })
  })
})

test.group('relation filter definition', () => {
  test('rejects a missing relation, Lucid-only callbacks on ApiSource, and a bad default', ({
    assert,
  }) => {
    const author = filter.relation('authorId').label('Author')
    assert.throws(
      () => author.options([{ value: '1', label: 'One' }]),
      /Filter "authorId": \.options\(\) does not apply to relation filters/
    )
    assert.equal(author.labelText, 'Author')
    assert.deepEqual(author.optionsList, [])

    assert.throws(
      () => filter.select('status').searchable(),
      /Filter "status": \.searchable\(\) only applies to relation filters/
    )

    assert.throws(
      () =>
        defineResource({
          ...base,
          source: relationSource(),
          filters: () => [filter.relation('categoryId')],
        }),
      /Filter "categoryId": no relation configured for "categoryId"/
    )

    const queried = filter.relation('authorId').optionsQuery(() => {})
    assert.throws(
      () =>
        defineResource({
          ...base,
          name: 'products',
          source: new ApiSource('http://example.test/products', { relations: { authorId: {} } }),
          filters: () => [queried],
        }),
      /Filter "authorId": \.optionsQuery\(\) requires supportsLookupCallbacks/
    )
    assert.isFunction(queried.optionsQueryFn)

    const labeled = filter.relation('authorId').optionLabel(() => 'Name')
    assert.throws(
      () =>
        defineResource({
          ...base,
          name: 'products',
          source: new ApiSource('http://example.test/products', { relations: { authorId: {} } }),
          filters: () => [labeled],
        }),
      /Filter "authorId": \.optionLabel\(\) requires supportsLookupCallbacks/
    )
    assert.isFunction(labeled.optionLabelFn)

    defineResource({
      ...base,
      name: 'products',
      source: new ApiSource('http://example.test/products', { relations: { authorId: {} } }),
      filters: () => [filter.relation('authorId').multiple().emptyOption('No author')],
    })

    const badDefault = filter.relation('authorId').default('abc')
    assert.throws(
      () =>
        defineResource({
          ...base,
          source: relationSource(),
          filters: () => [badDefault],
        }),
      /Filter "authorId": default "abc" is not an integer id/
    )
    assert.equal(badDefault.defaultValue, 'abc')

    const none = filter.relation('sku').emptyOption('None')
    defineResource({
      ...base,
      source: relationSource(),
      filters: () => [none],
    })
    assert.equal(none.emptyOptionLabel, 'None')

    defineResource({
      ...base,
      source: relationSource(),
      filters: () => [filter.relation('sku').default('abc-1')],
    })
  })

  test('a custom query replaces the generated callback and still receives _none', ({ assert }) => {
    let received: FilterValue | undefined
    const def = filter
      .relation('authorId')
      .multiple()
      .emptyOption('No author')
      .query((_query, value) => {
        received = value
      })
    const parsed = parseFilterInput([def], { authorId: [EMPTY_RELATION_TOKEN, '4'] })
    parsed.filterQueries?.authorId({}, parsed.values.authorId)
    assert.deepEqual(received, [EMPTY_RELATION_TOKEN, '4'])
  })

  test('a string key can use emptyOption, and _none is never sent to whereIn', ({ assert }) => {
    defineResource({
      ...base,
      source: relationSource({ supportsLookupCallbacks: true }),
      filters: () => [filter.relation('sku').multiple().emptyOption('No sku')],
    })

    const sku = filter.relation('sku').multiple().emptyOption('No sku')
    sku.relationKeyType = 'string'
    const parsed = parseFilterInput([sku], {
      sku: [EMPTY_RELATION_TOKEN, 'sku-1', EMPTY_RELATION_TOKEN],
    })
    assert.deepEqual(parsed.values, { sku: [EMPTY_RELATION_TOKEN, 'sku-1'] })

    const bare = filter.relation('sku')
    bare.relationKeyType = 'string'
    const dropped = parseFilterInput([bare], { sku: EMPTY_RELATION_TOKEN })
    assert.deepEqual(dropped.values, {})

    const events: string[] = []
    parsed.filterQueries?.sku(
      {
        whereNull(column: string) {
          events.push(`null ${column}`)
        },
        orWhereIn(column: string, values: unknown[]) {
          events.push(`in ${column}=${(values as string[]).join('|')}`)
        },
        where() {},
        whereIn() {},
      } as never,
      parsed.values.sku
    )
    assert.deepEqual(events, ['null sku', 'in sku=sku-1'])
    assert.notInclude(events.join(' '), EMPTY_RELATION_TOKEN)
  })

  test('supportsLookupCallbacks is read through a wrapped source', ({ assert }) => {
    const capable = relationSource({ supportsLookupCallbacks: true })
    defineResource({
      ...base,
      source: new ScopedSource(capable, 'postId', 1),
      filters: () => [filter.relation('authorId').optionsQuery(() => {})],
    })

    const plain = filter.relation('authorId').optionLabel(() => 'Name')
    assert.throws(
      () =>
        defineResource({
          ...base,
          source: new ScopedSource(relationSource(), 'postId', 1),
          filters: () => [plain],
        }),
      /Filter "authorId": \.optionLabel\(\) requires supportsLookupCallbacks/
    )
    assert.isFunction(plain.optionLabelFn)
  })
})

test.group('LucidSource relation lookup', () => {
  test('optionLabels is one whereIn and omits ids the query does not return', async ({ assert }) => {
    const calls: unknown[][] = []
    let scoped = false
    const rows = [
      { $primaryKeyValue: 7, fullName: 'Dana' },
      { $primaryKeyValue: 9, fullName: 'Sam' },
    ]

    function builder() {
      const api = {
        whereIn(column: string, values: unknown[]) {
          calls.push([column, values])
          return api
        },
        // oxlint-disable-next-line unicorn/no-thenable -- this stub is the thenable Lucid query builder
        then(onFulfilled: (value: typeof rows) => unknown) {
          return Promise.resolve(rows).then(onFulfilled)
        },
      }
      return api
    }

    const source = new LucidSource({} as unknown as LucidModel, {
      relations: {
        authorId: { model: () => ({ primaryKey: 'id', query: builder }) as unknown as LucidModel, labelColumn: 'fullName' },
      },
    })

    const labels = await source.optionLabels('authorId', ['7', '9', '11'], {
      scope: () => {
        scoped = true
      },
      label: (row) => `${row.fullName}!`,
    })

    assert.lengthOf(calls, 1)
    assert.deepEqual(calls[0], ['id', [7, 9, 11]])
    assert.isTrue(scoped)
    assert.isNotNull(labels)
    assert.equal(labels!.get('7'), 'Dana!')
    assert.equal(labels!.get('9'), 'Sam!')
    assert.isFalse(labels!.has('11'))
  })

  test('_none alone is whereNull, and _none plus ids stay in one group beside search', async ({
    assert,
  }) => {
    const events: string[] = []

    function make(depth: number) {
      const api = {
        where(first: unknown, second?: unknown) {
          if (typeof first === 'function') {
            events.push(`${depth}:group`)
            first(make(depth + 1))
            events.push(`${depth}:end`)
          } else {
            events.push(`${depth}:where ${String(first)}=${String(second)}`)
          }
          return api
        },
        whereNull(column: string) {
          events.push(`${depth}:whereNull ${column}`)
          return api
        },
        orWhereIn(column: string, values: unknown[]) {
          events.push(`${depth}:orWhereIn ${column}=${(values as Array<string | number>).join('|')}`)
          return api
        },
        whereIn(column: string, values: unknown[]) {
          events.push(`${depth}:whereIn ${column}=${(values as Array<string | number>).join('|')}`)
          return api
        },
        orWhereILike(column: string, value: string) {
          events.push(`${depth}:orWhereILike ${column}=${value}`)
          return api
        },
        orderBy() {
          return api
        },
        async paginate() {
          return { all: () => [], total: 0 }
        },
      }
      return api
    }

    const source = new LucidSource({ query: () => make(0) } as unknown as LucidModel, {
      searchable: ['title'],
    })
    const defs = [filter.relation('authorId').multiple().emptyOption('No author')]

    const combined = parseFilterInput(defs, { authorId: [EMPTY_RELATION_TOKEN, '7', '9'] })
    await source.list({
      page: 1,
      perPage: 10,
      search: 'alpha',
      filters: combined.values,
      filterQueries: combined.filterQueries,
    })

    assert.deepEqual(events, [
      '0:group',
      '1:orWhereILike title=%alpha%',
      '0:end',
      '0:group',
      '1:whereNull authorId',
      '1:orWhereIn authorId=7|9',
      '0:end',
    ])

    events.length = 0
    const onlyNone = parseFilterInput(defs, { authorId: EMPTY_RELATION_TOKEN })
    await source.list({
      page: 1,
      perPage: 10,
      filters: onlyNone.values,
      filterQueries: onlyNone.filterQueries,
    })
    assert.deepEqual(events, ['0:group', '1:whereNull authorId', '0:end'])
  })
})
