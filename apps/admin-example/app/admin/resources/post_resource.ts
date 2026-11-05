import Post from '#models/post'
import User from '#models/user'
import PostPolicy from '#policies/post_policy'
import PostTransformer from '#transformers/post_transformer'
import { changeAuthorValidator, postValidator } from '#validators/post'
import {
  type LucidQuery,
  LucidSource,
  action,
  bouncerPolicy,
  column,
  defineResource,
  field,
  indicator,
  relation,
  repeater,
  section,
} from 'dashkit'

const statusOptions = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
]

const visibilityOptions = [
  { value: 'public', label: 'Public' },
  { value: 'members', label: 'Members only' },
  { value: 'private', label: 'Private' },
]

const tagOptions = [
  { value: 'news', label: 'News' },
  { value: 'tips', label: 'Tips' },
  { value: 'release', label: 'Release' },
  { value: 'deep-dive', label: 'Deep dive' },
]

const blockTypeOptions = [
  { value: 'quote', label: 'Quote' },
  { value: 'image', label: 'Image' },
  { value: 'text', label: 'Text' },
]

export default defineResource({
  name: 'posts',
  nav: { group: 'Content', sort: 1 },
  authorize: bouncerPolicy(PostPolicy),
  source: new LucidSource(Post, {
    searchable: ['title'],
    relations: {
      authorId: { model: () => User, labelColumn: 'fullName' },
    },
  }),
  transformer: PostTransformer,
  validator: postValidator,
  form: () => [
    section('Content', { columns: 2 }, [
      field.text('title').span(2),
      field.textarea('body').span(2),
      field.select('status').options(statusOptions).reactive(),
      field
        .datetime('publishedAt')
        .label('Publish at')
        .visibleWhen((get) => get('status') === 'published'),
      field.relation('authorId').label('Author').searchable(),
      field
        .file('coverImage')
        .label('Cover image')
        .accept(['image/png', 'image/jpeg'])
        .maxSizeKb(5120)
        .span(2),
    ]),
    section('Settings', { columns: 2 }, [
      field.toggle('featured'),
      field.checkbox('allowComments').label('Allow comments'),
      field.radio('visibility').options(visibilityOptions),
      field.checkboxList('tags').options([
        { value: 'news', label: 'News' },
        { value: 'tips', label: 'Tips' },
        { value: 'release', label: 'Release' },
        { value: 'deep-dive', label: 'Deep dive' },
      ]),
      // carried through the form untouched — e.g. set by integrations
      field.hidden('internalRef'),
    ]),
    repeater('blocks', [
      field.select('type').options(blockTypeOptions),
      field.text('heading'),
      field.textarea('body'),
    ])
      .label('Content blocks')
      .max(20)
      .reorderable()
      .itemLabel('heading', 'Block'),
  ],
  table: () => [
    column('title').sortable(),
    column('status').badge({ colors: { draft: 'gray', published: '#16a34a' } }),
    column('featured').boolean(),
    column('visibility').icon({
      map: { public: 'globe', members: 'users', private: 'lock' },
      colors: { public: 'success', members: 'info', private: 'danger' },
    }),
    column('coverImage').label('Cover').image({ size: 40, rounded: true }),
    column('price').money('USD'),
    column('publishedAt').label('Published at').dateTime().sortable(),
  ],
  emptyState: {
    heading: 'No posts yet',
    description: 'Write your first post to get started.',
    icon: 'file-text',
  },
  filters: (filter) => [
    filter.select('status').options(statusOptions).multiple(),
    filter
      .ternary('featured', { trueLabel: 'Featured', falseLabel: 'Not featured' })
      .indicator('Pinned'),
    filter
      .select('tag')
      .label('Tag')
      .options(tagOptions)
      .query((query, value) => {
        query.whereLike('tags', `%${value}%`)
      }),
    filter.select('visibility').options(visibilityOptions).default('public'),
    filter
      .select('scope')
      .label('Scope')
      .options([{ value: 'all', label: 'All' }])
      .default('all')
      .query((query) => {
        query.whereNotNull('id')
      })
      .indicateUsing(() => indicator('All posts').removable(false)),
    filter
      .form('price', [field.number('min').label('Min'), field.number('max').label('Max')])
      .label('Price')
      .query((query, { min, max }) => {
        if (min != null) query.where('price', '>=', min)
        if (max != null) query.where('price', '<=', max)
      })
      .indicateUsing(({ min, max }, indicate) => [
        min != null && indicate(`Price ≥ ${min}`).removeField('min'),
        max != null && indicate(`Price ≤ ${max}`).removeField('max'),
      ]),
    filter.dateRange('publishedAt', { column: 'published_at' }).label('Published'),
    filter
      .checkbox('allowComments')
      .query((query) => {
        query.where('allow_comments', true)
      })
      .indicator('Comments open'),
    filter
      .relation('authorId')
      .label('Author')
      .searchable()
      .preload()
      .multiple()
      .emptyOption('No author')
      .optionLabel((user) => `${user.fullName} (${user.email})`)
      .optionsQuery<LucidQuery<typeof User>>((query) => {
        query.whereNot('email', 'like', '%@excluded.test')
      }),
  ],
  relations: () => [relation.hasMany('comments', 'postId').label('Comments')],
  actions: () => [
    action<Post>('delete')
      .label('Delete')
      .color('danger')
      .authorizationTooltip()
      .confirm({ heading: 'Delete post?', body: 'This cannot be undone.', submit: 'Delete' })
      .run(async ({ record, source, notify }) => {
        if (!record) return
        await source.delete(record.id)
        notify.success('Post deleted')
        return { redirect: '/admin/posts' }
      }),
    action<Post>('bulkDelete')
      .label('Delete selected')
      .color('danger')
      .bulk()
      .ability('delete')
      .confirm({ heading: 'Delete selected posts?', body: 'Published posts will be skipped.' })
      .run(async ({ records, source, notify }) => {
        if (!records) return
        for (const post of records) {
          await source.delete(post.id)
        }
        notify.success(`${records.length} post(s) deleted`)
        return { refresh: true }
      }),
    action<Post>('changeAuthor')
      .label('Change author')
      .form([field.relation('authorId').label('New author').searchable()])
      .fill(({ record }) => ({ authorId: record.authorId }))
      .validate(changeAuthorValidator)
      .run(async ({ record, data, source, notify }) => {
        if (!record) return
        await source.update(record.id, { authorId: data.authorId })
        notify.success('Author updated')
        return { refresh: true }
      }),
  ],
})
