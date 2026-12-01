import CommentResource from '#admin/resources/comment_resource'
import PostResource from '#admin/resources/post_resource'
import ProductResource from '#admin/resources/product_resource'
import Post from '#models/post'
import User from '#models/user'
import vine from '@vinejs/vine'
import {
  ApiSource,
  LucidSource,
  action,
  column,
  defineResource,
  field,
  filter,
  type ApiFilterQuery,
  type FilterValue,
  type LucidQuery,
  type QueryOf,
} from '@tzelonpulse/dashkit'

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

const statusOptions = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
]

/**
 * Typecheck fixture for the admin resources' filter callbacks. Not a Japa
 * test: `tsc` compiles it, and calling it would define throwaway resources.
 */
function filterQueryTypes(): void {
  void PostResource
  void ProductResource
  void CommentResource

  const _lucidQuery: AssertExact<QueryOf<LucidSource<typeof Post>>, LucidQuery<typeof Post>> = true
  const _apiQuery: AssertExact<QueryOf<ApiSource>, ApiFilterQuery> = true
  const titleColumn = column('title')
  const titleField = field.text('title')
  const _columnKey: AssertExact<typeof titleColumn.key, string> = true
  const _fieldKey: AssertExact<typeof titleField.key, 'title'> = true
  const _knownColumn: keyof Post = 'title'
  const _knownField: keyof Post = 'status'
  // @ts-expect-error not a column or field on Post
  const _unknownColumn: keyof Post = 'notARealColumn'
  void _lucidQuery
  void _apiQuery
  void _columnKey
  void _fieldKey
  void _knownColumn
  void _knownField
  void _unknownColumn

  const posts = defineResource({
    name: 'posts-query-types',
    source: new LucidSource(Post, {
      searchable: ['title'],
      relations: { authorId: { model: () => User, labelColumn: 'fullName' } },
    }),
    transformer: (row) => {
      const _row: AssertExact<typeof row, InstanceType<typeof Post>> = true
      const _title: AssertExact<typeof row.title, string> = true
      const _status: AssertExact<typeof row.status, 'draft' | 'published' | null> = true
      // @ts-expect-error not a column on Post. `any` would leave this unused.
      void row.notARealColumn
      void _row
      void _title
      void _status
      return { title: row.title, status: row.status }
    },
    validator: vine.object({}),
    form: () => [field.text('title')],
    table: () => [column('title')],
    filters: (filter) => [
      filter
        .select('status')
        .options(statusOptions)
        .query((query, value) => {
          query.where('status', value)
          query.whereLike('title', `%${value}%`)
          query.preload('author')
          // @ts-expect-error not a relation on Post. `any` would make this directive unused.
          query.preload('notARelation')
          const _exact: AssertExact<typeof query, LucidQuery<typeof Post>> = true
          void _exact
        }),
      filter.relation('authorId').optionsQuery<LucidQuery<typeof User>>((query) => {
        query.where('email', 'like', '%@example.test')
        query.orderBy('fullName', 'asc')
        const _exact: AssertExact<typeof query, LucidQuery<typeof User>> = true
        void _exact
      }),
    ],
    actions: () => [
      action<Post>('touch').run(({ record }) => {
        if (!record) return
        const _title: AssertExact<typeof record.title, string> = true
        const _status: AssertExact<typeof record.status, 'draft' | 'published' | null> = true
        // @ts-expect-error not a column on the Post row
        void record.notARealColumn
        void _title
        void _status
      }),
    ],
  })
  const _postsRow: AssertExact<ResourceRows<typeof posts>, Post> = true
  void _postsRow

  defineResource({
    name: 'products-query-types',
    source: new ApiSource('http://127.0.0.1/products'),
    transformer: (row) => row,
    validator: vine.object({}),
    form: () => [],
    filters: (filter) => [
      filter.select('category').query((query, value) => {
        const current: FilterValue | undefined = query.category
        void current
        void value
      }),
    ],
  })

  filter
    .select('status')
    .options(statusOptions)
    .query((query) => {
      // @ts-expect-error outside defineResource the query is unknown, not any
      query.where('status', 'draft')
    })

  defineResource({
    name: 'products-query-mismatch',
    source: new ApiSource('http://127.0.0.1/products'),
    transformer: (row) => row,
    validator: vine.object({}),
    form: () => [],
    // @ts-expect-error Lucid query builder is not ApiSource's filter params
    filters: () => [
      filter.select('category').query<LucidQuery<typeof Post>>((query, value) => {
        query.where('category', value)
      }),
    ],
  })
}

type ResourceRows<R> = R extends {
  source: { list(...args: never): Promise<{ rows: (infer Row)[] }> }
}
  ? Row
  : never

const _resourceRow: AssertExact<ResourceRows<typeof PostResource>, Post> = true
void _resourceRow

void filterQueryTypes
