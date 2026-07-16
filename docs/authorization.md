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
- `update`/`delete` denied per record → Save disabled / Delete button absent on that record.
- Unauthorized actions are filtered out of the schema — they never reach the client.
- A sneaky direct request still gets a 403, surfaced as an error toast.

## Bulk actions

Per-record: each selected record is checked individually; unauthorized ones are **skipped** (reported as a `skipped` count → info toast), a fully-denied selection is 403. Handlers receive only authorized records.

## Notes

- Record-level abilities are only evaluated when a record is in scope — a create page never calls `update`/`delete` checks (policies may dereference the record).
- The hook runs per request, per check; keep it cheap. Bouncer memoizes within a request.
