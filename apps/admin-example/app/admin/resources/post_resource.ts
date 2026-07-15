import Post from '#models/post'
import PostTransformer from '#transformers/post_transformer'
import { postValidator } from '#validators/post'
import { LucidSource, column, defineResource, field, section } from 'dashkit'

const statusOptions = [
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
]

export default defineResource({
  name: 'posts',
  source: new LucidSource(Post, { searchable: ['title'] }),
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
    ]),
  ],
  table: () => [
    column('title').sortable(),
    column('status').badge(),
    column('publishedAt').label('Published at').dateTime().sortable(),
  ],
})
