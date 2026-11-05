import vine from '@vinejs/vine'
import Comment from '#models/comment'
import Post from '#models/post'
import User from '#models/user'
import { LucidSource, action, column, defineResource, field, filter, section } from 'dashkit'

const statusOptions = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'spam', label: 'Spam' },
]

export default defineResource({
  name: 'comments',
  nav: {
    group: 'Content',
    sort: 2,
    // moderation queue size, recomputed per render
    badge: async () => {
      const [{ $extras }] = await Comment.query().where('status', 'pending').count('* as total')
      const pending = Number($extras.total)
      return pending > 0 ? pending : null
    },
  },
  source: new LucidSource(Comment, {
    searchable: ['authorName', 'body'],
    relations: {
      postId: { model: () => Post, labelColumn: 'title' },
      authorId: { model: () => User, labelColumn: 'fullName' },
    },
  }),
  transformer: (comment) => ({
    authorName: comment.authorName,
    body: comment.body,
    status: comment.status,
    postId: comment.postId,
    createdAt: comment.createdAt?.toISO() ?? null,
  }),
  validator: vine.object({
    authorName: vine.string().trim().maxLength(100),
    body: vine.string().trim().minLength(1),
    status: vine.enum(['pending', 'approved', 'spam']),
    postId: vine.number().positive(),
  }),
  form: () => [
    section('Comment', { columns: 2 }, [
      field.text('authorName').label('Author name'),
      field.relation('postId').label('Post').searchable(),
      field.textarea('body').span(2),
      field.select('status').options(statusOptions),
    ]),
  ],
  table: () => [
    column('authorName').label('Author').sortable(),
    column('body'),
    column('status').badge(),
    column('createdAt').label('Created').dateTime().sortable(),
  ],
  emptyState: {
    heading: 'No comments yet',
    description: 'Be the first to comment.',
    icon: 'message-square',
  },
  filters: () => [
    filter.select('status').options(statusOptions).multiple(),
    filter.relation('authorId').label('Commenter').searchable().emptyOption('No account'),
  ],
  actions: () => [
    action<Comment>('approve')
      .label('Approve')
      .run(async ({ record, source, notify }) => {
        if (!record) return
        await source.update(record.id, { status: 'approved' })
        notify.success('Comment approved')
        return { refresh: true }
      }),
    action<Comment>('bulkApprove')
      .label('Approve selected')
      .bulk()
      .run(async ({ records, source, notify }) => {
        if (!records) return
        for (const comment of records) {
          await source.update(comment.id, { status: 'approved' })
        }
        notify.success(`${records.length} comment(s) approved`)
        return { refresh: true }
      }),
    action<Comment>('delete')
      .label('Delete')
      .color('danger')
      .confirm({ heading: 'Delete comment?', submit: 'Delete' })
      .run(async ({ record, source, notify }) => {
        if (!record) return
        await source.delete(record.id)
        notify.success('Comment deleted')
        return { redirect: '/admin/comments' }
      }),
  ],
})
