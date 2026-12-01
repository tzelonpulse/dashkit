# Actions

Fields edit a record; **actions run behavior** — delete, approve, notify, kick off work. An action is: a trigger (button) → optional confirm or modal form → a server handler → a JSON result the client interprets. Handlers return data, never redirect-render.

## The DSL

```ts
import { action, field } from '@tzelonpulse/dashkit'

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
  owner?: unknown           // set for relation-scoped attach and detach
  relation?: {              // set for actions.attach/detach/bulkDetach
    name: string
    pivotKeys: string[]
    attached(ids: string[]): Promise<Set<string>>
    present(ids: string[]): Promise<Set<string>>   // unknown or outside attachQuery are absent
    attach(rows: Array<{ id: string; pivot?: Record<string, unknown> }>): Promise<void>
    detach(ids: string[]): Promise<void>
  }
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

`POST :prefix/:resource/actions/:name` is an Inertia endpoint. The body is `{ recordId?, recordIds?, context?, ...formFields }`. `context` is `'record' | 'table'`. It chooses the redirect only, never authorization.

The server authorizes the record first, then Vine validates. A validation failure is Adonis's own handling: the session middleware flashes the field errors and redirects back. An Inertia form that posted with `errorBag: action.<name>` reads that bag from `form.errors`. Unknown keys are stripped, so `recordId` never leaks into `data`.

`actions.attach()`, `actions.detach()`, and `actions.bulkDetach()` are prebuilt the same way as delete: a locked handler, `.before()` / `.after()`, and `.run()` throws. They post to `POST :prefix/:resource/:id/relations/:name/actions/:action`, not to the related resource's own action route. Attach's modal is the lazy form (`GET …/actions/attach/form`). The select is single; the body is `recordIds[]` (a single id is wrapped before Vine). Copy: confirm `Detach tag?`, toasts `Tag attached`, `1 tag detached`, `2 tags detached`, `1 tag attached, 1 skipped`. A denied attach or detach flashes the policy message and writes nothing. Bulk detach skips denied rows. An unknown id or an id outside `.attachQuery()` is a 422.

| Outcome | Response |
|---|---|
| Success | Flash the toast (`success`, or `error` when `notify.error` set it) and redirect. `actions.delete()` opts into the index redirect from a record page (`context` is not `table`). Everything else redirects back. |
| Denied, disabled, unknown record, or empty bulk selection | Flash `error` and redirect back. |
| `ctx.cancel()` | Flash `error` and redirect back. `after` does not run. |
| Unknown action name | `404`. |

Tests assert that outcome with `assertActionFlash` and `assertActionRedirect` from `@tzelonpulse/dashkit/testing`. There is no JSON `toast` or `refresh` body to assert. See [Running the tests](testing.md#schema-and-action-assertions).

There is no JSON `ActionResult` on the wire and no `X-Inertia` branch in the handler. The layout reads `flash.success` and `flash.error` and shows the toast. A table row does not carry the filled nodes. `GET :prefix/:resource/actions/:name/form?recordId=` stays JSON `{ form: SchemaNode[] }`, the same nodes the record page embeds. An unknown action or record is 404. An action with no `.form()`, or a bulk action, is 400. A denied or disabled record is 403, including a disabled action's policy message. The route is registered beside the POST action route and before `/:resource/:id`, so a record id cannot capture `actions`. The client never builds the URL: the spec's `formUrl` is the path.

## Where actions appear

- **Record pages** (edit + view header): all non-bulk actions, with unauthorized ones filtered out server-side. A modal form is built eagerly (`form` is the node array, `fill()` already applied).
- **Index rows**: plain, confirm, and modal-form actions. The table builds each spec once. A form action is `form: 'lazy'` plus `formUrl`. `fill()`, option loaders, and hints do not run while the table is built. The client GETs `formUrl?recordId=` every time that row's modal opens.
- **Bulk bar**: `.bulk()` actions, when rows are selected. A bulk action that also has `.form()` is omitted. Bulk modal forms are out of scope.

## Authorization

Every action checks an ability before running — `.ability('name')` or, by default, the action's own name — through the resource's `authorize` hook (so a Bouncer policy method named after the action just works). The hook may return `boolean` or `{ allowed, message? }`. `.visible()` / `.hidden()` add a non-policy condition on the raw record and are checked first.

`resolveActionAccess` returns `allowed`, `hidden`, or `disabled`. A denial hides the action unless it is a record action, the denial has a non-empty message, and the action called `.authorizationTooltip()`. Then the button stays on screen, disabled, and the message is the tooltip (`disabledActions` on the row and on the record page). Header actions (no record) and bulk actions stay hidden even with `.authorizationTooltip()`.

Anything other than `allowed` on `POST …/actions/:name` flashes `error` with the policy message (or `Not authorized to …`) and redirects back. The layout shows that text as an error toast. The form GET still returns `403 { message }`. A disabled button does not submit; calling the endpoint directly is still rejected. The confirm dialog is UX, not security — the server check is the gate. See [authorization](authorization.md).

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

The client posts `recordIds: [...]`. The server loads each record and runs the ability check **per record**: unauthorized records are *skipped* (`ActionContext.skipped` is set before the handler runs), a fully-denied selection flashes `error` and redirects back, and an empty selection does the same (`Bulk action requires recordIds`). The handler receives only the authorized survivors. The success flash is the toast. Prebuilt delete includes the skipped count in that message. A `.successNotification()` or a hand-written action still receives `skipped` on the context. The per-id `find` is the N+1 tracked on #58; chunking is #21.

## Prebuilt delete

`actions.delete()` and `actions.bulkDelete()` are factories. Each returns an ordinary `ActionDef` with the handler already set, so the access check and the `ActionSpec` path do not grow a new kind. There is no schema change. Both call `source.delete(id)` only, which is the same method on LucidSource, ApiSource, and ScopedSource.

```ts
import { actions } from '@tzelonpulse/dashkit'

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

The button sends `context`. `actions.delete()` calls `.redirectToIndexFromRecord()`, so a record-page delete (and a call that omits `context`) redirects to `indexUrl` (`/admin/posts`, or whatever the panel is mounted at) and flashes `Post deleted`. A custom action named `delete` does not. From a table, including an embedded relation table, the redirect is back to the page that posted, so `?filter`, `page`, and the owner URL stay. A bulk delete always redirects back.

`DELETE :resource/:id` stays the REST destroy route. Its flash uses the same singular label. The record page, each index row, and the bulk bar each render one Delete button; the action is that button.

## Validation errors in modals

Form, plain, and confirm buttons share one visit. A table passes `onRefresh`, so the post sends `only: ['errors', 'flash']` and the table reloads itself on success. A record page passes no refresh, so the visit has no `only` and uses `preserveState: 'errors'`: Vine errors stay in the modal, and a success remounts the page with the saved record. `preserveScroll` is always on. The modal also sets `errorBag: action.<name>`, so field errors are `form.errors`. Success closes the modal and the layout shows the flashed toast. Plain and confirm buttons clear their disabled state in `onFinish`, including after a 500, a network error, or a cancelled visit. A 403 or 404 while loading a lazy form shows a fixed toast, closes the modal, and re-fetches the table. The client cancels that GET when the modal closes and drops a response from an earlier open, so one row's values cannot fill another row's modal.

An embedded relation table lists the child resource's row actions, including form actions, the same way it lists confirm actions. The button posts to the child resource (`/admin/comments/actions/approve`), not to a route under the owner. That call uses the child's source directly.
