import type { LucidModel } from '@adonisjs/lucid/types/model'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import vine from '@vinejs/vine'
import {
  ApiSource,
  LucidSource,
  MULTI_SELECT_VALUE_CAP,
  buildFilterIndicators,
  buildTable,
  dateRangeBounds,
  column,
  defineResource,
  field,
  filter,
  indicator,
  parseFilterInput,
  toFilterSpec,
  type DataSource,
  type ListParams,
} from '../src/index.ts'
import { formatDateRangeBound } from '../src/data_source/lucid_source.ts'
import { useTimeZone } from './helpers/timezone.ts'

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
      { key: 'status', label: 'Status', type: 'select', options: statusOptions, multiple: false },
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

const visibilityOptions = [
  { value: 'public', label: 'Public' },
  { value: 'private', label: 'Private' },
]

test.group('parseFilterInput', () => {
  test('coerces each query-string shape and drops unknown options', ({ assert }) => {
    const defs = [filter.select('status').options(statusOptions).multiple()]

    assert.deepEqual(parseFilterInput(defs, { status: 'draft' }).values, { status: ['draft'] })
    assert.deepEqual(parseFilterInput(defs, { status: ['published', 'draft', 'published'] }).values, {
      status: ['published', 'draft'],
    })
    assert.deepEqual(parseFilterInput(defs, { status: { 1: 'published', 0: 'draft' } }).values, {
      status: ['draft', 'published'],
    })
    assert.deepEqual(parseFilterInput(defs, { status: ['draft', 'nope', ''] }).values, {
      status: ['draft'],
    })
    assert.deepEqual(parseFilterInput(defs, { status: 'a,b', sneaky: 'x' }).values, {})
  })

  test('caps a multi-select and keeps the first values', ({ assert }) => {
    const options = Array.from({ length: MULTI_SELECT_VALUE_CAP + 5 }, (_, index) => ({
      value: `v${index}`,
      label: `V${index}`,
    }))
    const parsed = parseFilterInput(
      [filter.select('status').options(options).multiple()],
      { status: options.map((option) => option.value) }
    )

    const values = parsed.values.status as string[]
    assert.lengthOf(values, MULTI_SELECT_VALUE_CAP)
    assert.equal(values[0], 'v0')
    assert.equal(values[MULTI_SELECT_VALUE_CAP - 1], `v${MULTI_SELECT_VALUE_CAP - 1}`)
  })

  test('ternary keeps true and false, and drops anything else', ({ assert }) => {
    const defs = [filter.ternary('featured')]

    assert.deepEqual(parseFilterInput(defs, { featured: 'true' }).values, { featured: true })
    assert.deepEqual(parseFilterInput(defs, { featured: 'false' }).values, { featured: false })
    assert.deepEqual(parseFilterInput(defs, { featured: false }).echo, { featured: false })
    assert.deepEqual(parseFilterInput(defs, { featured: 'maybe' }).echo, {})
    assert.deepEqual(parseFilterInput(defs, { featured: 'maybe' }).values, {})
  })

  test('a missing key uses the default; an empty value clears it', ({ assert }) => {
    const defs = [filter.select('visibility').options(visibilityOptions).default('public')]

    const absent = parseFilterInput(defs, {})
    assert.deepEqual(absent.values, { visibility: 'public' })
    assert.deepEqual(absent.echo, { visibility: 'public' })

    const cleared = parseFilterInput(defs, { visibility: '' })
    assert.deepEqual(cleared.values, {})
    assert.deepEqual(cleared.echo, { visibility: '' })

    const clearedList = parseFilterInput(
      [filter.select('status').options(statusOptions).multiple().default(['draft'])],
      { status: [''] }
    )
    assert.deepEqual(clearedList.values, {})
    assert.deepEqual(clearedList.echo, { status: '' })
  })

  test('regression: empty input keeps a defaulted filter query callback', ({ assert }) => {
    let called = false
    const parsed = parseFilterInput(
      [
        filter
          .select('visibility')
          .options(visibilityOptions)
          .default('public')
          .query(() => {
            called = true
          }),
      ],
      {}
    )

    assert.isFunction(parsed.filterQueries?.visibility)
    parsed.filterQueries?.visibility({}, parsed.values.visibility)
    assert.isTrue(called)
  })

  test('buildTable sends parsed values and callbacks, and echoes a cleared default', async ({
    assert,
  }) => {
    const received: ListParams[] = []
    const source = {
      async list(params: ListParams) {
        received.push(params)
        return { rows: [], total: 0, page: params.page, perPage: params.perPage }
      },
    } as unknown as DataSource

    const resource = defineResource({
      name: 'posts',
      source,
      transformer: (record) => record as Record<string, unknown>,
      validator: vine.object({}),
      form: () => [],
      table: () => [column('title')],
      filters: () => [
        filter.select('status').options(statusOptions).multiple(),
        filter
          .select('tag')
          .options([{ value: 'news', label: 'News' }])
          .query(() => {}),
        filter.select('visibility').options(visibilityOptions).default('public'),
      ],
    })

    const table = await buildTable(resource, {
      page: 1,
      perPage: 15,
      filters: { status: ['draft', 'published'], tag: 'news', visibility: '' },
      prefix: '/admin',
    })

    assert.deepEqual(table.filters, {
      status: ['draft', 'published'],
      tag: 'news',
      visibility: '',
    })
    assert.deepEqual(received[0].filters, {
      status: ['draft', 'published'],
      tag: 'news',
    })
    assert.isFunction(received[0].filterQueries?.tag)
    assert.isUndefined(received[0].filterQueries?.status)
    assert.isUndefined(received[0].filterQueries?.visibility)
  })
})

test.group('filter definition', () => {
  test('ternary labels default, and a bare ternary is valid', ({ assert }) => {
    const featured = filter.ternary('featured')
    assert.equal(featured.trueLabelText, 'Yes')
    assert.equal(featured.falseLabelText, 'No')
    assert.equal(featured.placeholderText, 'All')

    const named = filter.ternary('featured', {
      trueLabel: 'Featured',
      falseLabel: 'Not featured',
      placeholder: 'Any',
    })
    assert.equal(named.trueLabelText, 'Featured')
    assert.equal(named.placeholderText, 'Any')
  })

  test('a failing default or multiple call leaves the filter unchanged', ({ assert }) => {
    const status = filter.select('status').label('Status').options(statusOptions)
    assert.throws(
      () => status.default(true as never),
      /Filter "status": select default must be a string/
    )
    assert.equal(status.labelText, 'Status')
    assert.deepEqual(status.optionsList, statusOptions)
    assert.isUndefined(status.defaultValue)
    assert.isFalse(status.isMultiple)

    assert.throws(
      () => status.default('archived'),
      /Filter "status": default "archived" is not one of the options/
    )
    assert.isUndefined(status.defaultValue)

    const visibility = filter.select('visibility').options(visibilityOptions).default('public')
    assert.throws(
      () => visibility.options([{ value: 'private', label: 'Private' }]),
      /Filter "visibility": default "public" is not one of the options/
    )
    assert.deepEqual(visibility.optionsList, visibilityOptions)
    assert.equal(visibility.defaultValue, 'public')

    assert.throws(
      () => visibility.multiple(),
      /Filter "visibility": \.multiple\(\) does not match the string default/
    )
    assert.isFalse(visibility.isMultiple)
    assert.equal(visibility.defaultValue, 'public')

    const multi = filter.select('status').options(statusOptions).multiple()
    assert.throws(
      () => multi.default('draft' as never),
      /Filter "status": multi-select default must be a string\[\]/
    )
    assert.isUndefined(multi.defaultValue)
    assert.isTrue(multi.isMultiple)

    const featured = filter.ternary('featured', { trueLabel: 'Featured' })
    assert.throws(
      () => featured.multiple(),
      /Filter "featured": \.multiple\(\) only applies to select and relation filters/
    )
    assert.throws(
      () => featured.default('yes' as never),
      /Filter "featured": ternary default must be a boolean/
    )
    assert.equal(featured.type, 'ternary')
    assert.equal(featured.trueLabelText, 'Featured')
    assert.isUndefined(featured.defaultValue)
    assert.isFalse(featured.isMultiple)
  })

  test('duplicate keys and reserved ApiSource keys throw and leave the filter unchanged', ({
    assert,
  }) => {
    const base = {
      name: 'posts',
      transformer: (record: Record<string, unknown>) => record,
      validator: vine.object({}),
      form: () => [],
      table: () => [column('title')],
    }
    const source = { list: async () => ({ rows: [], total: 0, page: 1, perPage: 15 }) } as unknown as DataSource

    assert.throws(
      () =>
        defineResource({
          ...base,
          source,
          filters: () => [
            filter.select('status').options(statusOptions),
            filter.select('status').options(statusOptions),
          ],
        }),
      /Filter "status" is declared more than once/
    )

    const skip = filter.select('skip').label('Skip').options([{ value: '1', label: '1' }])
    assert.throws(
      () =>
        defineResource({
          ...base,
          name: 'products',
          source: new ApiSource('http://example.test/products'),
          filters: () => [skip],
        }),
      /Filter "skip" collides with reserved source parameter "skip"/
    )
    assert.equal(skip.labelText, 'Skip')
    assert.deepEqual(skip.optionsList, [{ value: '1', label: '1' }])

    defineResource({
      ...base,
      source,
      filters: () => [filter.select('q').options([{ value: 'a', label: 'A' }])],
    })
  })
})

test.group('LucidSource filter queries', () => {
  test('an orWhere callback stays inside its group, beside search and other filters', async ({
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
        orWhere(first: unknown, second?: unknown) {
          events.push(`${depth}:orWhere ${String(first)}=${String(second)}`)
          return api
        },
        orWhereILike(column: string, value: string) {
          events.push(`${depth}:orWhereILike ${column}=${value}`)
          return api
        },
        whereIn(column: string, values: unknown[]) {
          events.push(`${depth}:whereIn ${column}=${(values as string[]).join('|')}`)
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

    await source.list({
      page: 1,
      perPage: 10,
      search: 'alpha',
      filters: {
        status: ['draft', 'published'],
        authorId: 7,
        featured: false,
        tag: ['news', 'tips'],
      },
      filterQueries: {
        status: (query, value) => {
          const builder = query as { orWhere: (column: string, item: string) => void }
          for (const item of value as string[]) builder.orWhere('status', item)
        },
      },
    })

    assert.deepEqual(events, [
      '0:group',
      '1:orWhereILike title=%alpha%',
      '0:end',
      '0:group',
      '1:orWhere status=draft',
      '1:orWhere status=published',
      '0:end',
      '0:where authorId=7',
      '0:where featured=false',
      '0:whereIn tag=news|tips',
    ])
  })
})

test.group('buildFilterIndicators', () => {
  test('select, ternary, and relation chips use the same text as the client did', ({ assert }) => {
    const defs = [
      filter.select('status').options(statusOptions).multiple(),
      filter.ternary('featured', { trueLabel: 'Featured', falseLabel: 'Not featured' }),
      filter.relation('authorId').label('Author').multiple().emptyOption('No author'),
    ]
    const parsed = parseFilterInput(defs, {
      status: ['draft', 'published'],
      featured: 'false',
      authorId: ['_none', '7'],
    })

    assert.deepEqual(buildFilterIndicators(defs, parsed, { authorId: { '7': 'Dana Levi' } }, '_none'), [
      { filter: 'status', label: 'Status: Draft, Published', removable: true },
      { filter: 'featured', label: 'Featured: Not featured', removable: true },
      { filter: 'authorId', label: 'Author: No author, Dana Levi', removable: true },
    ])
  })

  test('a string, an array with falsy entries, and removable false', ({ assert }) => {
    const defs = [
      filter.select('status').options(statusOptions).indicateUsing((value) => `Status is ${value}`),
      filter
        .select('visibility')
        .options(visibilityOptions)
        .indicateUsing(() => [false, null, undefined, indicator('Locked').removable(false)]),
    ]
    const parsed = parseFilterInput(defs, { status: 'draft', visibility: 'public' })

    assert.deepEqual(buildFilterIndicators(defs, parsed, {}, '_none'), [
      { filter: 'status', label: 'Status is draft', removable: true },
      { filter: 'visibility', label: 'Locked', removable: false },
    ])
  })

  test('an unknown removeField throws', ({ assert }) => {
    const defs = [
      filter
        .select('status')
        .options(statusOptions)
        .indicateUsing((_value, indicate) => indicate('Nope').removeField('nope' as never)),
    ]
    const parsed = parseFilterInput(defs, { status: 'draft' })
    assert.throws(
      () => buildFilterIndicators(defs, parsed, {}, '_none'),
      /Filter "status": removeField "nope" is not a field on this filter/
    )
  })

  test('a throw inside indicateUsing is not swallowed', ({ assert }) => {
    const defs = [
      filter
        .select('status')
        .options(statusOptions)
        .indicateUsing(() => {
          throw new Error('indicator failed')
        }),
    ]
    const parsed = parseFilterInput(defs, { status: 'draft' })
    assert.throws(() => buildFilterIndicators(defs, parsed, {}, '_none'), /indicator failed/)
  })
})

test.group('checkbox filters', () => {
  test('parses on, off, cleared, invalid, and a default', ({ assert }) => {
    const checked = [filter.checkbox('overdue').default(true)]
    assert.deepEqual(parseFilterInput(checked, {}).values, { overdue: true })
    assert.deepEqual(parseFilterInput(checked, { overdue: '' }).values, {})
    assert.deepEqual(parseFilterInput(checked, { overdue: '' }).echo, { overdue: '' })
    assert.deepEqual(parseFilterInput(checked, { overdue: 'false' }).values, {})
    assert.deepEqual(parseFilterInput(checked, { overdue: 'false' }).echo, { overdue: false })
    assert.deepEqual(parseFilterInput(checked, { overdue: 'maybe' }).values, { overdue: true })

    const withQuery = parseFilterInput([filter.checkbox('overdue').query(() => {})], { overdue: '1' })
    assert.deepEqual(withQuery.values, { overdue: true })
    assert.isFunction(withQuery.filterQueries?.overdue)
    const off = parseFilterInput([filter.checkbox('overdue').query(() => {})], { overdue: '0' })
    assert.deepEqual(off.values, {})
    assert.isUndefined(off.filterQueries)
    assert.deepEqual(off.echo, { overdue: false })
  })

  test('a missing query throws on LucidSource and is allowed on ApiSource', ({ assert }) => {
    const base = {
      name: 'posts',
      transformer: (record: Record<string, unknown>) => record,
      validator: vine.object({}),
      form: () => [],
    }
    const overdue = filter.checkbox('overdue').label('Overdue')
    assert.throws(
      () =>
        defineResource({
          ...base,
          source: new LucidSource({} as never),
          filters: () => [overdue],
        }),
      /Filter "overdue": checkbox filters need \.query\(\) on LucidSource/
    )
    assert.equal(overdue.labelText, 'Overdue')
    assert.isUndefined(overdue.queryFn)

    const api = defineResource({
      ...base,
      name: 'products',
      source: new ApiSource('http://example.test/products'),
      filters: () => [filter.checkbox('inStock').toggle().label('In stock')],
    })
    const defined = api.filters?.() ?? []
    assert.deepEqual(toFilterSpec(defined[0]), {
      type: 'checkbox',
      key: 'inStock',
      label: 'In stock',
      toggle: true,
    })
  })

  test('the checkbox spec records toggle and the chip is the indicator', ({ assert }) => {
    const defs = [filter.checkbox('overdue').toggle().indicator('Overdue')]
    const parsed = parseFilterInput(defs, { overdue: true })
    assert.deepEqual(buildFilterIndicators(defs, parsed, {}, '_none'), [
      { filter: 'overdue', label: 'Overdue', removable: true },
    ])
    assert.deepEqual(buildFilterIndicators(defs, parseFilterInput(defs, { overdue: false }), {}, '_none'), [])
  })
})

test.group('form filters', () => {
  const price = () =>
    filter.form('price', [field.number('min').label('Min'), field.number('max').default(20)])

  test('coerces fields, drops an invalid date, an unknown key, and an array value', ({ assert }) => {
    let data: unknown
    const defs = [
      filter.form('price', [field.number('min'), field.number('max')]).query((_query, value) => {
        data = value
      }),
      filter.form('on', [field.date('day')]),
    ]
    const parsed = parseFilterInput(defs, {
      price: { min: '10', max: '', extra: '1', nope: ['9'] },
      on: { day: '2026-02-30' },
    })
    parsed.filterQueries?.price({}, parsed.values.price)
    assert.deepEqual(data, { min: 10, max: null })
    assert.deepEqual(parsed.echo.price, { min: 10, max: '' })
    assert.notProperty(parsed.values, 'on')
    assert.notProperty(parsed.echo, 'on')

    const real = parseFilterInput(defs, { on: { day: '2026-02-28' } })
    assert.deepEqual(real.values.on, { day: '2026-02-28' })
    const short = parseFilterInput(defs, { on: { day: '2026-2-28' } })
    assert.notProperty(short.values, 'on')
  })

  test('a cleared field stays empty and a missing field uses its default', ({ assert }) => {
    const defs = [price()]
    const missing = parseFilterInput(defs, {})
    assert.deepEqual(missing.values.price, { min: null, max: 20 })

    const cleared = parseFilterInput(defs, { price: { max: '' } })
    assert.notProperty(cleared.values, 'price')
    assert.deepEqual(cleared.echo.price, { max: '' })
    assert.isUndefined(cleared.filterQueries)

    const one = parseFilterInput(defs, { price: { min: '4' } })
    assert.deepEqual(one.values.price, { min: 4, max: 20 })
  })

  test('duplicate names, brackets, an unsupported type, and a missing query throw', ({ assert }) => {
    assert.throws(
      () => filter.form('price', [field.number('min'), field.number('min')]),
      /field "min" is declared more than once/
    )
    assert.throws(
      () => filter.form('price', [field.text('a[b]')]),
      /cannot contain "\[" or "\]"/
    )
    assert.throws(
      () => filter.form('price', [field.textarea('body')] as never),
      /type "textarea"/
    )

    const bare = filter.form('price', [field.number('min')]).label('Price')
    assert.throws(
      () =>
        defineResource({
          name: 'posts',
          source: new LucidSource({} as never),
          transformer: (record: Record<string, unknown>) => record,
          validator: vine.object({}),
          form: () => [],
          filters: () => [bare],
        }),
      /form filters need \.query\(\) on LucidSource/
    )
    assert.equal(bare.labelText, 'Price')

    const api = defineResource({
      name: 'products',
      source: new ApiSource('http://example.test/products'),
      transformer: (record: Record<string, unknown>) => record,
      validator: vine.object({}),
      form: () => [],
      filters: () => [filter.form('price', [field.number('min'), field.number('max')])],
    })
    const spec = toFilterSpec(api.filters?.()[0] ?? filter.form('missing', []))
    assert.equal(spec.type, 'form')
    if (spec.type === 'form') {
      assert.deepEqual(
        spec.fields.map((item) => item.key),
        ['min', 'max']
      )
    }
  })

  test('an unknown removeField throws when the chips are built', ({ assert }) => {
    const defs = [
      filter
        .form('price', [field.number('min')])
        .indicateUsing((_data, indicate) => indicate('Min').removeField('nope' as never)),
    ]
    const parsed = parseFilterInput(defs, { price: { min: '1' } })
    assert.throws(
      () => buildFilterIndicators(defs, parsed, {}, '_none'),
      /removeField "nope" is not a field on this filter/
    )
  })
})

test.group('date range filters', () => {
  test('day bounds in Asia/Jerusalem are half-open instants', ({ assert }) => {
    const bounds = dateRangeBounds(
      { from: '2026-01-15', until: '2026-01-15' },
      { time: false, zone: 'Asia/Jerusalem' }
    )
    assert.equal(bounds.from?.operator, '>=')
    assert.equal(bounds.from?.at.zoneName, 'Asia/Jerusalem')
    assert.equal(bounds.from?.at.toISO(), '2026-01-15T00:00:00.000+02:00')
    assert.equal(bounds.until?.operator, '<')
    assert.equal(bounds.until?.at.toISO(), '2026-01-16T00:00:00.000+02:00')
  })

  test('day bounds span the Asia/Jerusalem late-October fallback', ({ assert }) => {
    const bounds = dateRangeBounds(
      { from: '2026-10-25', until: '2026-10-25' },
      { time: false, zone: 'Asia/Jerusalem' }
    )
    assert.equal(bounds.from?.at.toISO(), '2026-10-25T00:00:00.000+03:00')
    assert.equal(bounds.until?.at.toISO(), '2026-10-26T00:00:00.000+02:00')
    assert.equal(bounds.until?.at.toUTC().toISO(), '2026-10-25T22:00:00.000Z')
  })

  test('time mode in Asia/Jerusalem keeps the instant', ({ assert }) => {
    const bounds = dateRangeBounds(
      { from: '2026-01-15T10:00:00.000Z', until: '2026-01-15T12:00:00.000Z' },
      { time: true, zone: 'Asia/Jerusalem' }
    )
    assert.equal(bounds.from?.operator, '>=')
    assert.equal(bounds.from?.at.toISO(), '2026-01-15T12:00:00.000+02:00')
    assert.equal(bounds.until?.operator, '<=')
    assert.equal(bounds.until?.at.toISO(), '2026-01-15T14:00:00.000+02:00')
  })

  test('time mode keeps both offsets of the Asia/Jerusalem fallback hour', ({ assert }) => {
    const bounds = dateRangeBounds(
      { from: '2026-10-25T01:30:00+03:00', until: '2026-10-25T01:30:00+02:00' },
      { time: true, zone: 'Asia/Jerusalem' }
    )
    assert.equal(bounds.from?.at.toUTC().toISO(), '2026-10-24T22:30:00.000Z')
    assert.equal(bounds.until?.at.toUTC().toISO(), '2026-10-24T23:30:00.000Z')
  })

  test('an inverted range is kept and not swapped', ({ assert }) => {
    const parsed = parseFilterInput([filter.dateRange('createdAt')], {
      createdAt: { from: '2026-10-15', until: '2026-10-01' },
    })
    assert.deepEqual(parsed.values.createdAt, { from: '2026-10-15', until: '2026-10-01' })
  })

  test('buildTable sends app-zone instants when a date range has no custom query', async ({
    assert,
  }) => {
    using _tz = useTimeZone('Asia/Jerusalem')
    const received: ListParams[] = []
    const source = {
      async list(params: ListParams) {
        received.push(params)
        return { rows: [], total: 0, page: params.page, perPage: params.perPage }
      },
    } as unknown as DataSource
    const resource = defineResource({
      name: 'posts',
      source,
      transformer: (record) => record as Record<string, unknown>,
      validator: vine.object({}),
      form: () => [],
      table: () => [column('title')],
      filters: () => [filter.dateRange('publishedAt', { column: 'published_at' })],
    })

    await buildTable(resource, {
      page: 1,
      perPage: 15,
      filters: { publishedAt: { from: '2026-10-01', until: '2026-10-15' } },
      prefix: '/admin',
    })

    assert.deepEqual(received[0].filters?.publishedAt, { from: '2026-10-01', until: '2026-10-15' })
    assert.isUndefined(received[0].filterQueries)
    assert.equal(received[0].dateRanges?.publishedAt.column, 'published_at')
    assert.equal(received[0].dateRanges?.publishedAt.from?.operator, '>=')
    assert.equal(received[0].dateRanges?.publishedAt.from?.at.toISO(), '2026-10-01T00:00:00.000+03:00')
    assert.equal(received[0].dateRanges?.publishedAt.until?.operator, '<')
    assert.equal(received[0].dateRanges?.publishedAt.until?.at.toISO(), '2026-10-16T00:00:00.000+03:00')
  })

  test('a custom date-range query receives the raw value', ({ assert }) => {
    const seen: unknown[] = []
    const def = filter.dateRange('publishedAt', { column: 'published_at' }).query((_query, data) => {
      seen.push(data)
    })
    const parsed = parseFilterInput([def], {
      publishedAt: { from: '2026-10-01', until: '2026-10-15' },
    })
    assert.isUndefined(parsed.dateRanges)
    parsed.filterQueries?.publishedAt({}, parsed.values.publishedAt as never)
    assert.deepEqual(seen, [{ from: '2026-10-01', until: '2026-10-15' }])
  })

  test('a date range without .query() is allowed on LucidSource', ({ assert }) => {
    const resource = defineResource({
      name: 'posts',
      source: new LucidSource({} as never),
      transformer: (record) => record as Record<string, unknown>,
      validator: vine.object({}),
      form: () => [],
      table: () => [column('title')],
      filters: () => [filter.dateRange('createdAt')],
    })
    assert.equal(resource.filters?.()[0]?.key, 'createdAt')
  })

  test('postgres binds a UTC offset instant and other dialects keep wall time', ({ assert }) => {
    const at = DateTime.fromISO('2026-10-25T00:00:00.000+03:00', { setZone: true })
    assert.equal(formatDateRangeBound(at, 'postgres'), '2026-10-24T21:00:00.000Z')
    assert.equal(formatDateRangeBound(at, 'better-sqlite3'), '2026-10-25 00:00:00')
    assert.equal(formatDateRangeBound(at, 'mysql'), '2026-10-25 00:00:00')
    assert.equal(formatDateRangeBound(at, 'oracle'), '2026-10-25 00:00:00')
  })

  test('chips name each bound and can be removed separately', ({ assert }) => {
    const defs = [filter.dateRange('publishedAt').label('Published')]
    const parsed = parseFilterInput(defs, { publishedAt: { from: '2026-10-01', until: '2026-10-15' } })
    assert.deepEqual(buildFilterIndicators(defs, parsed, {}, '_none'), [
      { filter: 'publishedAt', label: 'Published from Oct 1, 2026', removeField: 'from', removable: true },
      { filter: 'publishedAt', label: 'Published until Oct 15, 2026', removeField: 'until', removable: true },
    ])
  })
})
