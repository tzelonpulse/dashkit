import vine from '@vinejs/vine'
import Tag from '#models/tag'
import { LucidSource, actions, column, defineResource, field, section } from '@tzelonpulse/dashkit'

/**
 * The related side of posts ↔ tags. Its own delete and bulk delete must
 * not appear inside the post's BelongsToMany manager.
 */
export default defineResource({
  name: 'tags',
  nav: { group: 'Content', sort: 3 },
  source: new LucidSource(Tag, { searchable: ['name'] }),
  transformer: (tag) => ({
    id: tag.id,
    name: tag.name,
  }),
  validator: vine.object({
    name: vine.string().trim().maxLength(100),
  }),
  form: () => [section('Tag', {}, [field.text('name')])],
  table: () => [column('name').sortable()],
  perPageOptions: [10, 15, 20],
  defaultPerPage: 15,
  actions: () => [actions.delete<Tag>(), actions.bulkDelete<Tag>()],
})
