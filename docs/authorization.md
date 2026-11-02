# Authorization

One optional hook per resource decides everything. **The server handlers are the real gate** (403s); the schema's `abilities` and action filtering are UI truth-telling on top — buttons the user can't use are hidden, never just disabled-and-hoped-for.

## The seam

```ts
type AuthorizeHook = (context: {
  http: HttpContext
  ability: string          // see vocabulary below
  record?: unknown         // present for record-level checks
}) => boolean | Promise<boolean>
```

Absent hook = everything allowed (Filament's non-strict default). Any closure works:

```ts
// products: a read-and-edit catalog — creation belongs to the upstream service
authorize: ({ ability }) => ability !== 'create',
```

## Bouncer in one line

```ts
import { bouncerPolicy } from 'dashkit'
import PostPolicy from '#policies/post_policy'

authorize: bouncerPolicy(PostPolicy),
```

`bouncerPolicy` calls `ctx.bouncer.with(Policy).allows(ability, record?)`. Dashkit's ability names double as **policy method names**, so an AdonisJS policy reads exactly like a Filament one:

```ts
export default class PostPolicy extends BasePolicy {
  viewAny(user: User) { return true }
  view(user: User, post: Post) { return true }
  create(user: User) { return true }
  update(user: User, post: Post) { return true }
  delete(user: User, post: Post) { return post.status === 'draft' }
  changeAuthor(user: User, post: Post) { return true }   // custom action ability
}
```

Requires `@adonisjs/bouncer` configured in the host app (`node ace add @adonisjs/bouncer`). A host **without** `ctx.bouncer` fails closed.

## Ability vocabulary & where it's enforced

| Ability | Checked on | Record-level? |
|---|---|---|
| `viewAny` | index page, relation-options endpoint, **nav visibility** | no |
| `create` | create page, store | no |
| `view` | show page | yes |
| `update` | edit page (incl. reactive reloads), update | yes |
| `delete` | destroy | yes |
| *action name* (or `.ability('…')` override) | running that action | yes |

## UI consequences (automatic)

- `viewAny` denied → the resource disappears from the sidebar and its pages 403.
- `create` denied → no New button (+ 403 on the routes).
- `update`/`delete` denied per record → Save disabled / Delete button absent on that record's form.
- Index rows carry their own `abilities` (`view`, `update`, `delete`) and `actions` (the row-action names that row may run). View, Edit, and each row action render only when that row allows them. `TableSchema.meta.abilities.update` / `delete` stay table-level: "may be allowed for some rows", not "every row".
- Unauthorized actions are filtered out of the schema — they never reach the client. Denied row actions are hidden; a disabled control with the policy's reason is out of scope (slice 2b).
- A sneaky direct request still gets a 403, surfaced as an error toast. A 403 from a row action also re-fetches the table, so a permission that went stale between render and click disappears.

## `.visible()` and `.hidden()`

Policy abilities are not the only condition. An action can declare a server-side predicate on the raw record (before the transformer). The closure is never sent to the client.

```ts
action<Post>('publish')
  .ability('update')                           // policy method; default is the action name
  .visible((post) => post.status === 'draft')  // also required
  .hidden((post) => post.archived)             // inverse; if both are set, both must pass
  .confirm({ heading: 'Publish?' })
  .run(async ({ record, source }) => {
    await source.update(record!.id, { status: 'published' })
  })
```

```ts
type VisibleFn<T> = (
  record: T,
  ctx: { http?: HttpContext; can: CanFn }
) => boolean | Promise<boolean>
```

`http` is optional on purpose. The handlers always pass the request into `buildForm`, `buildTable`, and `handleAction`. A schema build with no request — unit tests, mostly — omits it, and the type says so instead of pretending a missing context is an `HttpContext`. A closure that reads `ctx.http` has to run on a path that passed one.

One helper, `isActionAllowed`, decides for the index row, the form page, and the action endpoint:

```
allowed = can(abilityName ?? name, record)
  && (visibleFn ? await visibleFn(record, ctx) : true)
  && (hiddenFn ? !(await hiddenFn(record, ctx)) : true)
```

A `.visible()` failure is a 403 from `POST …/actions/:name`, same as a policy denial, so a hidden action cannot be called directly. Relation tables on an edit page use the child resource's hook for every ability. On a view page the table is read-only: `view` still comes from `can('view', row)`, and `update`, `delete`, and `actions` are forced off (`false` / `[]`).

## Cost

An index page asks `authorize` about `rows × (view, update, delete, plus each distinct row-action ability)`. The checks for one row run together (`Promise.all`). Within one request the `CanFn` is memoized on `(ability, record id)`, so a custom action that `.ability('delete')` does not call `delete` a second time for that same row. There is no cross-request cache and no batch `authorizeMany` — a second policy path could disagree with the per-record gate, and at these page sizes (15–25 rows) the checks are cheap once the rows are loaded.

If a policy reads a relation (`post.authorId` → a team), preload it in the resource's index query. Do not query inside the policy, or the page becomes an N+1. Filament's bulk actions avoid per-record checks for the same reason and use `deleteAny()` instead; dashkit keeps the per-record check (bulk already skips unauthorized rows) and relies on the memo plus that preload.

## Bulk actions

Per-record: each selected record is checked individually; unauthorized ones are **skipped** (reported as a `skipped` count → info toast), a fully-denied selection is 403. Handlers receive only authorized records.

## Notes

- Record-level abilities are only evaluated when a record is in scope — a create page never calls `update`/`delete` checks (policies may dereference the record). The index is the exception: every visible row is in scope, and its `view` / `update` / `delete` checks run while the table is built.
- The hook runs per request. dashkit memoizes `(ability, record id)` for that request; Bouncer may memoize further inside one `allows()` call. Keep the hook itself cheap, and preload anything it reads (see Cost).
