import Post from '#models/post'
import User from '#models/user'
import vine from '@vinejs/vine'
import { ApiSource, LucidSource, defineResource, field, type LucidQuery, type QueryOf } from '@tzelonpulse/dashkit'

/**
 * `any` is assignable both ways, so a plain annotation cannot see it.
 * `0 extends 1 & any` is true, and that makes `IsExact` false.
 */
type IsAny<T> = 0 extends 1 & T ? true : false

type IsExact<A, B> =
  IsAny<A> extends true
    ? false
    : IsAny<B> extends true
      ? false
      : (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
        ? (<T>() => T extends B ? 1 : 2) extends <T>() => T extends A ? 1 : 2
          ? true
          : false
        : false

type AssertExact<A, B> = IsExact<A, B> extends true ? true : never

type PriceData = { min: number | null; max: number | null }

/**
 * Typecheck fixture for form-filter data and queries. Not a Japa test.
 * `tsc` compiles it, and calling it would define throwaway resources.
 */
function formFilterTypes(): void {
  defineResource({
    name: 'posts-form-types',
    source: new LucidSource(Post, {
      relations: { authorId: { model: () => User, labelColumn: 'fullName' } },
    }),
    transformer: (row) => ({ title: row.title }),
    validator: vine.object({}),
    form: () => [],
    filters: (filter) => [
      filter
        .form('price', [field.number('min'), field.number('max')])
        .query((query, data) => {
          const _data: AssertExact<typeof data, PriceData> = true
          const _query: AssertExact<typeof query, LucidQuery<typeof Post>> = true
          // @ts-expect-error min and max are the only fields
          void data.nope
          void _data
          void _query
        })
        .indicateUsing((_data, indicate) => {
          // @ts-expect-error removeField only accepts declared field names
          indicate('x').removeField('nope')
          return null
        }),
      filter.dateRange('publishedAt').query((query, data) => {
        const _data: AssertExact<typeof data, { from: string | null; until: string | null }> = true
        const _query: AssertExact<typeof query, LucidQuery<typeof Post>> = true
        void _data
        void _query
      }),
    ],
  })

  defineResource({
    name: 'products-form-types',
    source: new ApiSource('http://127.0.0.1/products'),
    transformer: (row) => ({ name: row.name }),
    validator: vine.object({}),
    form: () => [],
    filters: (filter) => [
      filter.form('price', [field.number('min'), field.number('max')]).query((query, data) => {
        const _query: AssertExact<typeof query, QueryOf<ApiSource>> = true
        const _data: AssertExact<typeof data, PriceData> = true
        void query.min
        void _query
        void _data
      }),
    ],
  })

  defineResource({
    name: 'products-form-mismatch',
    source: new ApiSource('http://127.0.0.1/products'),
    transformer: (row) => ({ name: row.name }),
    validator: vine.object({}),
    form: () => [],
    // @ts-expect-error a Lucid query builder is not ApiSource's filter params
    filters: (filter) => [
      filter.form('price', [field.number('min')]).query<LucidQuery<typeof Post>>((query) => {
        query.where('price', '>=', 1)
      }),
    ],
  })

  defineResource({
    name: 'posts-form-field',
    source: new LucidSource(Post),
    transformer: (row) => ({ title: row.title }),
    validator: vine.object({}),
    form: () => [],
    filters: (filter) => [
      // @ts-expect-error textarea is not one of the five form-filter field types
      filter.form('body', [field.textarea('body')]),
    ],
  })
}

void formFilterTypes
