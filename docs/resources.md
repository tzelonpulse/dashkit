# Resources

A resource is **one declarative file**. Everything the admin shows for an entity — list page, create/edit forms, view page, actions, menu entry, permissions — derives from it. Dashkit provides seven generic handlers and two generic pages; your file is the only thing that differs between entities.

## Anatomy

```ts
import vine from '@vinejs/vine'
import Post from '#models/post'
import PostPolicy from '#policies/post_policy'
import PostTransformer from '#transformers/post_transformer'
import {
  LucidSource, action, bouncerPolicy, column, defineResource, field, filter, section,
} from 'dashkit'

export default defineResource<Post>({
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
  filters: () => [ /* see tables.md#filters */ ],
  actions: () => [ /* see actions.md */ ],

  // which record property is the identifier (default: 'id')
  idKey: 'id',
})
```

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
| delete | `DELETE /admin/posts/:id` |
| relation-select option search | `GET /admin/posts/rel/:field` |
| actions | `POST /admin/posts/actions/:name` |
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
