# Resources

A resource is **one declarative file**. Everything the admin shows for an entity — list page, create/edit forms, view page, actions, menu entry, permissions — derives from it. Dashkit provides seven generic handlers and two generic pages; your file is the only thing that differs between entities.

## Anatomy

```ts
import vine from '@vinejs/vine'
import Post from '#models/post'
import PostPolicy from '#policies/post_policy'
import PostTransformer from '#transformers/post_transformer'
import {
  LucidSource, action, bouncerPolicy, column, defineResource, field, filter, relation, section,
} from '@tzelonpulse/dashkit'

export default defineResource({
  // URL slug + registry key: /admin/posts, registry.get('posts')
  name: 'posts',

  // sidebar entry — see navigation.md
  nav: { group: 'Content', sort: 1 },

  // authorization seam — see authorization.md. Absent = everything allowed.
  authorize: bouncerPolicy(PostPolicy),

  // where rows live — Lucid, a remote API, or your own implementation.
  // Everything below `source` is identical regardless. See data-sources.md.
  source: new LucidSource(Post, { searchable: ['title'] }),

  // row → the serialized value map forms/tables consume (JSON-safe values!).
  // Either a plain function or an @adonisjs/core BaseTransformer subclass.
  transformer: PostTransformer,

  // THE validation authority (create + update). Raw vine.object() is fine —
  // dashkit compiles it once. Client-side hints are derived from it.
  validator: vine.object({
    title: vine.string().trim().maxLength(255),
    status: vine.enum(['draft', 'published']),
  }),

  form: () => [ /* see forms.md */ ],
  table: () => [ /* see tables.md */ ],
  emptyState: {
    heading: 'No posts yet',
    description: 'Write your first post to get started.',
    icon: 'file-text',
  },
  // footer page sizes. Omit both to keep default 15 and no selector.
  perPageOptions: [10, 25, 50, 100],
  defaultPerPage: 25,
  filters: (filter) => [ /* see tables.md#filters */ ],
  actions: () => [ /* see actions.md */ ],
  // child tables on the edit and view pages — see below
  relations: () => [relation.hasMany('comments', 'postId').label('Comments')],

  // which record property is the identifier (default: 'id')
  idKey: 'id',
})
```

Never pass a type argument to `defineResource`. The row type comes from the source: `new LucidSource(Post)` makes the transformer callback's `row` exactly `InstanceType<typeof Post>`. `defineResource<Post>(...)` is the wrong place to name it, and it also turns query inference off.

Register it in the preload:

```ts
// start/dashkit.ts
dashkit.register([PostResource, CommentResource, ProductResource])
```

## What one file buys

For `name: 'posts'` under `prefix: '/admin'`:

| Page/behavior | URL |
|---|---|
| index (table: sort/search/filters/pagination/bulk) | `GET /admin/posts` |
| create form | `GET /admin/posts/create` → `POST /admin/posts` |
| view page (read-only infolist) | `GET /admin/posts/:id` |
| edit form (+ reactive reloads) | `GET /admin/posts/:id/edit` → `PUT /admin/posts/:id` |
| delete | `DELETE /admin/posts/:id` (REST) and `actions.delete()` / `actions.bulkDelete()` |
| relation-select option search | `GET /admin/posts/rel/:field` |
| actions | `POST /admin/posts/actions/:name` |
| relation managers (child table on edit/view) | `GET /admin/posts/:id/edit?relation=comments` |
| nested child create/edit/delete | `/admin/posts/:id/relations/comments/...` |
| sidebar entry, success toasts, authorization checks | automatic |

## The three declarations of a field key

A field key (e.g. `title`) appears in three places that must agree — the transformer output, the validator, and the form definition. Keys use **camelCase** (matching Lucid model properties; Lucid maps them to snake_case columns). The `make:dashkit:resource` generator stamps all three together.

## Transformers

The contract is one function: `record → Record<string, unknown>` with **JSON-safe values** (a luxon `DateTime` must become an ISO string, etc.). Two accepted forms:

```ts
// plain function — great for simple resources
transformer: (comment) => ({
  authorName: comment.authorName,
  createdAt: comment.createdAt?.toISO() ?? null,
}),

// or the official AdonisJS transformer class
import { BaseTransformer } from '@adonisjs/core/transformers'
export default class PostTransformer extends BaseTransformer<Post> {
  toObject() {
    return { ...this.pick(this.resource, ['id', 'title']), publishedAt: this.resource.publishedAt?.toISO() ?? null }
  }
}
```

## Relation managers

A HasMany child can be managed without leaving the owner. `relations()` names a **registered** resource and the foreign key that points back at the owner:

```ts
import { relation } from '@tzelonpulse/dashkit'

relations: () => [relation.hasMany('comments', 'postId').label('Comments')],
```

On the owner's edit and view pages the server compiles that into a tab plus a `TableSchema` — the same table the child already has, scoped so every list/create/update/delete forces `postId` to this owner. A submitted foreign key that points somewhere else is overwritten. A child that belongs to a different owner is a 404 on the nested routes. The foreign key field is omitted from the nested form and from the embedded table.

The view page is read-only: each embedded row's `view` follows the child policy, and `update`, `delete`, and row actions are forced off, so there is no Edit, no row action, and no New button. The edit page follows the child resource's policy per row (its actions, filters, and `authorize` hook). A child the user cannot `viewAny` is left out of the tab strip. Tab badges use `DataSource.count()` (one query per relation) and fall back to `list` when a source has no `count`. There is no `meta.count`.

Table state is namespaced so it doesn't collide with the owner form's reactive query string: `?relation=comments&rel[q]=&rel[page]=&rel[perPage]=&rel[filter][status]=`. `rel[perPage]` is resolved against the child resource's `perPageOptions`, not the owner's.

| | URL |
|---|---|
| embedded table | `GET /admin/posts/:id/edit?relation=comments` |
| create | `GET/POST /admin/posts/:id/relations/comments` |
| view / edit | `GET /admin/posts/:id/relations/comments/:childId` (+ `/edit`, `PUT`, `DELETE`) |

Saving a child redirects back to the owner. Belongs-to stays a `relation-select`. A short list of values stays a repeater.

### BelongsToMany

```ts
relations: () => [
  relation.hasMany('comments', 'postId').label('Comments'),
  relation
    .belongsToMany('tags', {
      resource: 'tags',
      recordTitle: 'name',
      pivot: [field.number('order')],
    })
    .attachQuery((query) => query.where('active', true))
    .actions(() => [actions.attach(), actions.detach(), actions.bulkDetach()]),
],
```

The first argument is the Lucid relation name on the owner. `resource` is the registered related resource, whose table columns and `viewAny` are reused. `recordTitle` labels the attach select. `pivot` is field definitions: the same fields are the attach form inputs and extra table columns. Relations are keyed by `def.name` (the resource name for HasMany, the Lucid name for BelongsToMany), so two managers can point at one resource.

`manyToMany()` lives on the owner's source. Lucid implements it with `owner.related(name)` (`attach`, `detach`, pivot columns in `$extras`). At boot, `defineResource` checks that the model relation is `manyToMany`, that every pivot field is a `pivotColumns` entry, and that the source implements `manyToMany()`. ApiSource throws: it is HasMany-only. A thin `PivotScopedSource` feeds `buildTable`. Its `create`, `update`, and `delete` throw, so the related record is never removed by detach.

The table is on the view page and the edit page. Attach, detach, and bulk detach render only on edit. The related resource's own delete, bulk delete, and other actions do not render here. View and Edit links go to the related resource's own pages. There is no nested create.

Attach is a header modal. The select reads `GET …/relations/:name/attach-options`, which is unattached rows only (`whereNotIn` against a pivot subquery, ordered by `recordTitle`, capped, `whereILike` when `q` is set). The select is single in this slice. The POST body is still `recordIds[]`. Submit checks again: an unknown id, or an id `attachQuery()` would hide, is a 422 and nothing is written. An id that is already attached is skipped (`1 tag attached, 1 skipped`). Pivot values are saved on attach and shown in the table. Editing them later is out of scope.

```bash
node ace make:dashkit:relation-manager Post tags name --attach
# → app/admin/relations/posts_tags_relation.ts
# refuses to overwrite an existing file (exit 1)
```

`--attach` adds the three actions. Without it, the file is the `belongsToMany` spec only.

## Scaffolding

```bash
node ace make:dashkit:resource Widget
# → app/admin/resources/widget_resource.ts (never overwrites an existing file)
```

## Reference implementations

`apps/admin-example/app/admin/resources/` contains three complete resources:
- `post_resource.ts` — everything: all field types, policy authorization, actions, bulk, filters, uploads, repeater.
- `comment_resource.ts` — the minimal one-file resource (inline transformer + validator, relation to Post, moderation action).
- `product_resource.ts` — API-backed (`ApiSource`): same DSL, rows live in another service.
