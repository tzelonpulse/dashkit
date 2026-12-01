# Dashboards and widgets

The panel root is a dashboard of stat cards. You declare the widgets in one file. The server resolves each value and sends a `DashboardSchema`. One generic page renders it. There is no per-dashboard React component.

Chart widgets, table widgets, dashboard filters, and polling are not in this slice.

## Define

```ts
import Post from '#models/post'
import { stat } from '@tzelonpulse/dashkit'

export const draftPostsWidget = stat('Drafts', async () => {
  // Lucid's query builder count() returns rows, not a number.
  // The total is $extras.total. Postgres returns that as a string.
  // A stat accepts a finite number or a string, including a numeric string.
  const [row] = await Post.query().where('status', 'draft').count('* as total')
  return row.$extras.total
})
  .description('Waiting for review')
  .url('/admin/posts?filter[status][]=draft')
```

`Number(row.$extras.total)` is the way to get a number when you need one. `LucidSource.count()` already returns a number. The same closure shape works for an `ApiSource`: call `list()` and return `page.total` (ApiSource has no `count()`).

```ts
import { ApiSource, stat } from '@tzelonpulse/dashkit'

stat('Products', async () => {
  const source = new ApiSource(process.env.API_EXAMPLE_URL!)
  const page = await source.list({ page: 1, perPage: 1 })
  return page.total
}).url('/admin/products')
```

Register the list once. A second call throws.

```ts
dashkit.dashboard([draftPostsWidget, publishedPostsWidget])
```

`clearDashboard()` removes it so a later `dashboard()` can register a different list. `GET /admin` then uses the fallback below.

## Route

`GET /admin` (the `router.dashkit` prefix) renders `dashkit/dashboard` with `{ dashboard, nav }`.

```ts
interface StatWidget {
  kind: 'stat'
  key: string
  label: string
  description?: string
  url?: string
  state: { status: 'ok'; value: number | string } | { status: 'error' }
}

interface DashboardSchema {
  widgets: StatWidget[]
  empty?: string
}
```

The error lives on `state`, not on a separate kind, so a later chart or table widget can reuse it.

When no dashboard is registered, `GET /admin` redirects to the first nav item the current user can see. When that list is empty, the same URL renders `dashkit/dashboard` with `empty: "Nothing is available yet."` and no widgets. The response is 200, not an error and not a 403. The Dashboard nav item is absent in both cases.

## Widget contract

- **Key.** The default is the snake_case of the label. `.key('drafts')` overrides it. A duplicate key throws at registration and names both widgets. The key is the React key. A later slice can use it as `GET :prefix/widgets/:key`. This slice does not add that route.
- **URL.** `.url()` throws unless the value starts with `/` or is an `http(s)` URL. `javascript:` and protocol-relative `//` never reach an `href`. The client checks again before rendering a link.
- **Visibility.** `.visible(ctx)` may be sync or async. Every widget's `visible` runs, and finishes, before any value closure starts. `false` omits the widget. A throw hides the widget and is logged. The value closure does not run in either case.
- **Values.** The visible closures run together with `Promise.allSettled`. One rejection does not reject the page.
- **Timeout.** Each widget has its own timeout, 5 seconds unless `.timeout(ms)` sets another positive number. The card becomes the error state when it fires. A hung stat does not leave the others waiting on it past that limit.
- **Return value.** A finite number or any string is sent as `state.value`. Anything else, including the row array Lucid's `count()` returns, and `NaN`, is the error state. A numeric string is kept so a Postgres count can be returned as `$extras.total`.
- **Errors.** The client receives `{ status: 'error' }` and renders "Couldn't load". The message is not in the props. The server logs `ctx.logger.error({ err, widget: key }, ...)`.
- **Numbers.** The client formats numeric values with the cached `Intl.NumberFormat` and `DEFAULT_COLUMN_LOCALE` (`en-US`). `.format()` options are not part of this slice. A non-numeric string is shown as text.

The value closure receives the `HttpContext` and may ignore it. It is app code. It can query Lucid or call an `ApiSource`. Dashkit does not import either adapter to resolve a widget.

Cache a slow stat in the app. Dashkit does not cache.

## Navigation

A registered dashboard adds a **Dashboard** item pinned first, ahead of `nav.sort` and registration order. It is not a sortable entry. It is active only when the path is exactly the panel prefix, so `/admin/posts` does not highlight it. See [Navigation](navigation.md).

## Generator

```bash
node ace make:dashkit:widget DraftPosts
```

This writes `app/admin/widgets/draft_posts_widget.ts`:

```ts
export const draftPostsWidget = stat('Draft Posts', async () => {
  return 0
})
```

The file comments the Lucid `count()` shape above, because the scaffold does not assume a `Post` model exists. Register it with `dashkit.dashboard([draftPostsWidget])`. Running the command again writes nothing and exits with code 1. There is no `--chart` or `--table` flag until those kinds exist.

## Example

`apps/admin-example` registers three stats: draft posts and published posts via the Lucid count above, and products via `ApiSource.list().total`. Drafts links to `/admin/posts?filter[status][]=draft`.
