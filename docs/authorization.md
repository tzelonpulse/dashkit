# Authorization

One optional hook per resource decides everything. **The server handlers are the real gate** (403s); the schema's `abilities` and action filtering are UI truth-telling on top. A denied action is hidden, or — for a record action that opts in — disabled with the policy's reason. Either way a direct request is rejected.

## The seam

```ts
type AuthorizeHook = (context: {
  http: HttpContext
  ability: string          // see vocabulary below
  record?: unknown         // present for record-level checks
}) => boolean | AccessResult | Promise<boolean | AccessResult>

interface AccessResult {
  allowed: boolean
  message?: string   // explicit denial reason only; "" is treated as absent
}
```

Absent hook = everything allowed (Filament's non-strict default). Any closure works:

```ts
// products: a read-and-edit catalog — creation belongs to the upstream service
authorize: ({ ability }) => ability !== 'create',
```

## Bouncer in one line

```ts
import { bouncerPolicy } from '@tzelonpulse/dashkit'
import PostPolicy from '#policies/post_policy'

authorize: bouncerPolicy(PostPolicy),
```

`bouncerPolicy` calls `ctx.bouncer.with(Policy).execute(ability, record?)` and reads the `AuthorizationResponse`. A plain `false` has no message (Bouncer does not invent one). Only `AuthorizationResponse.deny('…')` with a non-empty message is passed through. Dashkit's ability names double as **policy method names**, so an AdonisJS policy reads exactly like a Filament one:

```ts
export default class PostPolicy extends BasePolicy {
  viewAny(user: User) { return true }
  view(user: User, post: Post) { return true }
  create(user: User) { return true }
  update(user: User, post: Post) { return true }
  delete(user: User, post: Post) {
    return post.status === 'draft'
      ? true
      : AuthorizationResponse.deny('Only drafts can be deleted')
  }
  changeAuthor(user: User, post: Post) { return true }   // custom action ability
}
```

Requires `@adonisjs/bouncer` configured in the host app (`node ace add @adonisjs/bouncer`). A host **without** `ctx.bouncer` fails closed.

## Ability vocabulary & where it's enforced

| Ability | Checked on | Record-level? |
|---|---|---|
| `access` | a custom page and its nav item | no |
| `viewAny` | index page, relation-options endpoint, **nav visibility** | no |
| `create` | create page, store | no |
| `view` | show page | yes |
| `update` | edit page (incl. reactive reloads), update | yes |
| `delete` | destroy | yes |
| *action name* (or `.ability('…')` override) | running that action | yes |

## UI consequences (automatic)

- `access` denied on a page → the page disappears from the sidebar and a direct GET is 403. The page loader does not run. See [Custom pages](pages.md).
- `viewAny` denied → the resource disappears from the sidebar and its pages 403.
- `create` denied → no New button (+ 403 on the routes).
- `update` denied per record → Save disabled on that record's form. A delete action is hidden, or disabled with a tooltip when it opted in.
- Index rows carry their own `abilities` (`view`, `update`, `delete`) and `actions` (the row-action names that row may run). View, Edit, and each row action render only when that row allows them. `TableSchema.meta.abilities.update` / `delete` stay table-level: "may be allowed for some rows", not "every row".
- Unauthorized actions are filtered out of the schema. The default is still hidden. A record action that calls `.authorizationTooltip()` stays visible but disabled, with the policy message as the tooltip (`disabledActions`). A denial without a message stays hidden, tooltip or not. Header actions (no record) and bulk actions stay hidden in this slice.
- A sneaky direct request still gets a 403, surfaced as an error toast. The body is `{ message }`. When the policy denied with a message, that text replaces `Not authorized to …`, whether or not the action opted into the tooltip. A denied row action flashes `error` and redirects back, so the layout toasts the policy message and the page reloads. A 403 or 404 while loading a row's modal form shows a fixed toast, closes the modal, and re-fetches the table.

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
type CanFn = (ability: ResourceAbility, record?: unknown) => Promise<boolean> | boolean
type AccessFn = (ability: ResourceAbility, record?: unknown) => Promise<AccessResult>

type VisibleFn<T> = (
  record: T,
  ctx: { http?: HttpContext; can: CanFn }
) => boolean | Promise<boolean>
```

`CanFn` stays a boolean. Callers write `if (await can(...))`, and an `AccessResult` object is always truthy, so a denial would slip through if `can` returned it. `accessFor` is the same memoized check with the message. `canFor` is `(await access(...)).allowed`. `.visible()` / `.hidden()` still receive `can`, not `access`.

`http` is optional on purpose. The handlers always pass the request into `buildForm`, `buildTable`, and `handleAction`. A schema build with no request — unit tests, mostly — omits it, and the type says so instead of pretending a missing context is an `HttpContext`. A closure that reads `ctx.http` has to run on a path that passed one.

One helper, `resolveActionAccess`, decides for the index row, the record page, and the action endpoint. The order is fixed:

```
visible() === false OR hidden() === true  → hidden   (the policy is not consulted)
access(ability).allowed                   → allowed
record action + message + .authorizationTooltip() → disabled
anything else                             → hidden
```

Header actions (`record` null) and `.bulk()` actions never return `disabled`. `disabledActions` is omitted when empty, on the row and on the record page. On a row, `actions` is only the allowed names. On a record page, `meta.actions` still includes a disabled action's spec so the button can render, and `meta.disabledActions` carries the message.

A hidden or disabled action flashes `error` and redirects back from `POST …/actions/:name`, so it cannot be called directly. The flash uses the policy text when the denial had one. The form GET still returns that text as a JSON 403. HasMany tables on an edit page use the child resource's hook for every ability. A BelongsToMany table still uses the child for `view`, `update`, and `delete` (the View and Edit links). `attach` and `detach` run on the parent policy: `attach(user, owner)` and `detach(user, owner, related)`. Detach is per row, in parallel, so a bulk detach can skip a denied row. When `bouncerPolicy` was given a class without `attach` or `detach`, that request uses `update` once per owner and every row of that owner shares the result. A plain authorize hook is called with the ability name as given. A lazy `bouncerPolicy(() => import('#policies/post_policy'))` is not a class (Bouncer resolves it inside `execute`), so the named ability runs and a denial is not replaced by `update`. A bulk detach whose ids are not on the pivot flashes `None of the selected records are attached` and redirects back. Defining the method replaces that fallback. The related resource's `viewAny` is still required. On a view page the table is read-only: `view` still comes from `can('view', row)`, and `update`, `delete`, and `actions` are forced off (`false` / `[]`) with no `disabledActions`. Attach and detach are not rendered there. A denied POST still flashes the policy message and leaves the pivot unchanged.

## Cost

An index page asks `authorize` about `rows × (view, update, delete, plus each distinct row-action ability)`. The checks for one row run together (`Promise.all`). Within one request the memo stores one normalized `AccessResult` per `(ability, record id)`, and `canFor` and `accessFor` share it, so a custom action that `.ability('delete')` does not call `delete` a second time for that same row. `.visible()` / `.hidden()` run before that check, so a hidden action does not add a policy call. There is no cross-request cache and no batch `authorizeMany` — a second policy path could disagree with the per-record gate, and at these page sizes (default 15, at most 100 rows, about seven times a 15-row page) the checks are cheap once the rows are loaded. The 100 cap is what keeps that cost bounded.

If a policy reads a relation (`post.authorId` → a team), preload it in the resource's index query. Do not query inside the policy, or the page becomes an N+1. Filament's bulk actions avoid per-record checks for the same reason and use `deleteAny()` instead; dashkit keeps the per-record check (bulk already skips unauthorized rows) and relies on the memo plus that preload.

## Bulk actions

Per-record: each selected record is checked individually; unauthorized ones are **skipped** (`ActionContext.skipped`). The success flash is the toast. Prebuilt delete includes the skipped count in that message. A fully-denied selection, and an empty selection, flash `error` and redirect back. Handlers receive only authorized records.

## Notes

- Record-level abilities are only evaluated when a record is in scope — a create page never calls `update`/`delete` checks (policies may dereference the record). The index is the exception: every visible row is in scope, and its `view` / `update` / `delete` checks run while the table is built.
- The hook runs per request. dashkit memoizes `(ability, record id)` for that request; Bouncer may memoize further inside one `execute()` call. Keep the hook itself cheap, and preload anything it reads (see Cost).
