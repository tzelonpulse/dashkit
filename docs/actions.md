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

Chainables: `.label()` `.color('default'|'danger')` `.confirm(spec)` `.form(fields)` `.fill(({record}) => values)` `.validate(vineSchema)` `.ability(name)` `.visible(record => boolean)` `.hidden(record => boolean)` `.authorizationTooltip()` `.bulk()` `.run(handler)`.

## What the handler receives

```ts
interface ActionContext<T> {
  record: T | null          // the target (null for bulk)
  records?: T[]             // bulk: the selection, already filtered to authorized records
  data: Record<string, unknown>  // validated modal-form input ({} without a form)
  source: DataSource<T>     // the resource's own source
  notify: { success(m); info(m); error(m) }  // → toast instruction to the client
  http: HttpContext         // full Adonis context (auth, request, …)
}
```

## The result contract

Handlers return a JSON `ActionResult`; the client interprets it:

```ts
{ refresh?: boolean;   // router.reload() — table/schema refetch
  redirect?: string;   // router.visit(url); toast fires AFTER navigation settles
  download?: string;   // window.location = url
  toast?: ToastSpec }  // usually set via notify.* instead
```

Everything travels over one generic endpoint: `POST :prefix/:resource/actions/:name` with body `{ recordId?, recordIds?, ...formFields }`. Modal-form input validates through the action's own Vine schema (unknown keys are stripped, so `recordId` never leaks into `data`).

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

The client posts `recordIds: [...]`. The server loads each record and runs the ability check **per record**: unauthorized records are *skipped* (the response carries a `skipped` count, shown as an info toast), a fully-denied selection is a 403, an empty selection a 400. The handler receives only the authorized survivors.

## Validation errors in modals

A 422 from the action's validator maps onto the modal's fields (the modal stays open). Non-422 failures (403/500) surface as an error toast.
