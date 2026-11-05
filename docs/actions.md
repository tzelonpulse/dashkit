# Actions

Fields edit a record; **actions run behavior** — delete, approve, notify, kick off work. An action is: a trigger (button) → optional confirm or modal form → a server handler → a JSON result the client interprets. Handlers return data, never redirect-render.

## The DSL

```ts
import { action, field } from 'dashkit'

actions: () => [
  // confirm-style
  action<Post>('delete')
    .label('Delete').color('danger')
    .authorizationTooltip()
    .confirm({ heading: 'Delete post?', body: 'This cannot be undone.', submit: 'Delete' })
    .run(async ({ record, source, notify }) => {
      await source.delete(record!.id)
      notify.success('Post deleted')
      return { redirect: '/admin/posts' }
    }),

  // modal-form action — reuses the SAME field system
  action<Post>('changeAuthor')
    .label('Change author')
    .form([field.relation('authorId').label('New author').searchable()])
    .fill(({ record }) => ({ authorId: record.authorId }))       // initial modal values
    .validate(vine.object({ authorId: vine.number().positive() })) // per-action authority
    .run(async ({ record, data, source, notify }) => {
      await source.update(record!.id, { authorId: data.authorId })
      notify.success('Author updated')
      return { refresh: true }
    }),

  // plain — no confirm, no form: click → run
  action<Comment>('approve')
    .run(async ({ record, source, notify }) => {
      await source.update(record!.id, { status: 'approved' })
      notify.success('Comment approved')
      return { refresh: true }
    }),
]
```

Chainables: `.label()` `.color('default'|'danger')` `.confirm(spec)` `.form(fields)` `.fill(({record}) => values)` `.validate(vineSchema)` `.ability(name)` `.visible(record => boolean)` `.hidden(record => boolean)` `.authorizationTooltip()` `.bulk()` `.run(handler)` `.before(ctx)` `.after(ctx)` `.successNotification(message)`.

`.confirm()` merges. A second call keeps every field the new spec does not set. A plain action must include a heading; building the spec throws `Action "name" .confirm() needs a heading` when it does not. A prebuilt action's defaults supply the heading, so a body-only override keeps it.

## What the handler receives

```ts
interface ActionContext<T> {
  record: T | null          // the target (null for bulk)
  records?: T[]             // bulk: the selection, already filtered to authorized records
  data: Record<string, unknown>  // validated modal-form input ({} without a form)
  source: DataSource<T>     // the resource's own source
  notify: { success(m); info(m); error(m) }  // → toast instruction to the client
  http: HttpContext         // full Adonis context (auth, request, …)
  skipped: number           // bulk records the ability check skipped; 0 for a record action
  resource: {
    name: string
    labels: { singular: string; plural: string }  // "Post" / "posts"
    idKey: string
    indexUrl: string        // registry prefix + name, e.g. "/admin/posts"
  }
  cancel(message?: string): never  // 200 + error toast; deletes nothing; after does not run
}
```

`resource.labels` comes from `resourceLabels()`: `plural` is `nav.label` or the humanized name, lowercased, and `singular` strips a trailing "s" from that plural and capitalizes the first letter. The same pair is used for empty-state headings and the created/saved/deleted flashes. A nav label wins over the resource name. There is no separate model-label setting in this slice.

`cancel()` throws an internal sentinel. `handleAction` turns that into `200` with an error toast (`Action cancelled` when the message is omitted). Any other throw stays a `500` and is not reported as a cancel.

`handleAction` runs `.before()`, then the handler, then `.after()`, for every action. A bulk action still sees one pair of hooks around the whole set, because the handler receives the authorized records together. `after` does not run when `before` cancels or throws, or when the handler throws.

## The result contract

Handlers return a JSON `ActionResult`; the client interprets it:

```ts
{ refresh?: boolean;   // router.reload() — table/schema refetch
  redirect?: string;   // router.visit(url); toast fires AFTER navigation settles
  download?: string;   // window.location = url
  toast?: ToastSpec }  // usually set via notify.* instead
```

Everything travels over one generic endpoint: `POST :prefix/:resource/actions/:name` with body `{ recordId?, recordIds?, context?, ...formFields }`. `context` is `'record' | 'table'`. It chooses navigation only, never authorization. Modal-form input validates through the action's own Vine schema (unknown keys are stripped, so `recordId` never leaks into `data`).

## Where actions appear

- **Record pages** (edit + view header): all non-bulk actions, with unauthorized ones filtered out server-side.
- **Index rows**: confirm-style/plain actions only (a modal form needs a record in scope at build time to resolve `fill()`).
- **Bulk bar**: `.bulk()` actions, when rows are selected.

## Authorization

Every action checks an ability before running — `.ability('name')` or, by default, the action's own name — through the resource's `authorize` hook (so a Bouncer policy method named after the action just works). The hook may return `boolean` or `{ allowed, message? }`. `.visible()` / `.hidden()` add a non-policy condition on the raw record and are checked first.

`resolveActionAccess` returns `allowed`, `hidden`, or `disabled`. A denial hides the action unless it is a record action, the denial has a non-empty message, and the action called `.authorizationTooltip()`. Then the button stays on screen, disabled, and the message is the tooltip (`disabledActions` on the row and on the record page). Header actions (no record) and bulk actions stay hidden even with `.authorizationTooltip()`.

Anything other than `allowed` is a 403 `{ message }` from `POST …/actions/:name`. The policy message replaces `Not authorized to …` when the denial had one. The client shows that text in an error toast. A disabled button does not submit; calling the endpoint directly is still rejected. A 403 from an index row action also re-fetches the table. The confirm dialog is UX, not security — the server check is the gate. See [authorization](authorization.md).

## Bulk actions

```ts
action<Post>('bulkDelete')
  .label('Delete selected').color('danger')
  .bulk()
  .ability('delete')
  .confirm({ heading: 'Delete selected posts?' })
  .run(async ({ records, source, notify }) => {
    for (const post of records!) await source.delete(post.id)
    notify.success(`${records!.length} post(s) deleted`)
    return { refresh: true }
  }),
```

The client posts `recordIds: [...]`. The server loads each record and runs the ability check **per record**: unauthorized records are *skipped* (`ActionContext.skipped` is set before the handler runs), a fully-denied selection is a 403, an empty selection a 400. The handler receives only the authorized survivors. When the response includes `skipped`, the client shows it as an info toast and then the action's own toast, so the action toast sits in front of the stack. The prebuilt delete's default toast already names the skip, so that response omits `skipped`. A `.successNotification()` or a hand-written action still receives the count. The per-id `find` is the N+1 tracked on #58; chunking is #21.

## Prebuilt delete

`actions.delete()` and `actions.bulkDelete()` are factories. Each returns an ordinary `ActionDef` with the handler already set, so the access check and the `ActionSpec` path do not grow a new kind. There is no schema change. Both call `source.delete(id)` only, which is the same method on LucidSource, ApiSource, and ScopedSource.

```ts
import { actions } from 'dashkit'

actions: () => [
  actions.delete<Post>(),
  actions.bulkDelete<Post>().confirm({ body: 'Published posts will be skipped.' }),
]
```

`actions.delete<Post>()` takes an optional type argument so the hooks see that row. It defaults to `any`, like `action()`. Inferring the row from the resource is a later change.

What the factory sets:

| | `delete()` | `bulkDelete()` |
|---|---|---|
| name | `delete` | `bulkDelete` |
| ability | `delete` | `delete` |
| color | `danger` | `danger` |
| label | `Delete` | `Delete selected` |
| other | `.authorizationTooltip()` | `.bulk()` and `.authorizationTooltip()` |

Confirm and the success toast are functions of the resource labels, resolved when the spec is built and when the action runs. A resource named `posts` with no nav label reads:

- Row and record confirm: heading `Delete post?`, body `This cannot be undone.`, submit `Delete`. Toast: `Post deleted`.
- Bulk confirm: heading `Delete selected posts?`. Toast: `2 posts deleted`, or `2 posts deleted, 1 skipped` when a row was denied. One deleted record reads `1 post deleted`.

The heading lowercases the first letter of `singular` so it sits in the question. The toast and the flashes keep the capitalized singular. `.confirm({ body })` merges into those defaults, so the heading stays. `.successNotification(string | (ctx) => string)` replaces the toast. `.label()` still changes the button.

`.run()` throws `Action "delete" is prebuilt; use .before()/.after() instead of .run()` (the name is the action's). The handler only deletes. `handleAction` runs the hooks. Inside `before`, `ctx.cancel(message?)` deletes nothing.

The button sends `context`. From a record page the result is `{ redirect: indexUrl }` using `registry.prefix` (`/admin/posts`, or whatever the panel is mounted at). From a table, including an embedded relation table, the result is `{ refresh: true }`. The table reloads itself and keeps `?filter`, `page`, and the owner URL. A call that omits `context` still redirects a record delete and refreshes a bulk delete.

`DELETE :resource/:id` stays the REST destroy route. Its flash uses the same singular label. The record page, each index row, and the bulk bar each render one Delete button; the action is that button.

## Validation errors in modals

A 422 from the action's validator maps onto the modal's fields (the modal stays open). Non-422 failures (403/500) surface as an error toast.
