import { test } from '@japa/runner'
import type { HttpContext } from '@adonisjs/core/http'
import { handleDashboard } from '../src/controllers/dashboard_handlers.ts'
import { isNavItemActive } from '../src/client/nav_active.ts'
import { deferred } from './helpers/deferred.ts'
import { resolveDashboard } from '../src/schema/dashboard_builder.ts'
import { buildNav, DashkitRegistry, stat } from '../src/index.ts'

function fakeCtx(logs: Array<{ err: unknown; widget: string; message: string }> = []) {
  return {
    logger: {
      error(payload: { err: unknown; widget: string }, message: string) {
        logs.push({ err: payload.err, widget: payload.widget, message })
      },
    },
  } as unknown as HttpContext
}

test.group('stat widgets', () => {
  test('url() accepts an absolute path or http(s), and rejects other schemes', async ({
    assert,
  }) => {
    const schema = await resolveDashboard(
      [
        stat('Drafts', async () => 1).url('/admin/posts?filter[status][]=draft'),
        stat('Docs', async () => 1).url('https://example.com/docs'),
      ],
      fakeCtx()
    )
    assert.equal(schema.widgets[0]?.url, '/admin/posts?filter[status][]=draft')
    assert.equal(schema.widgets[1]?.url, 'https://example.com/docs')

    assert.throws(
      () => stat('Drafts', async () => 1).url('javascript:alert(1)'),
      /must start with "\/" or be an http\(s\) URL/
    )
    assert.throws(
      () => stat('Drafts', async () => 1).url('data:text/html,hi'),
      /must start with "\/" or be an http\(s\) URL/
    )
    assert.throws(
      () => stat('Drafts', async () => 1).url('//evil.example/phish'),
      /must start with "\/" or be an http\(s\) URL/
    )
    assert.throws(
      () => stat('Drafts', async () => 1).url('admin/posts'),
      /must start with "\/" or be an http\(s\) URL/
    )
  })

  test('a second dashboard() throws', ({ assert }) => {
    const registry = new DashkitRegistry()
    registry.dashboard([stat('Drafts', async () => 1)])
    assert.throws(
      () => registry.dashboard([stat('Other', async () => 2)]),
      'Dashkit: a dashboard is already registered.'
    )
  })

  test('a duplicate widget key throws and names both widgets', ({ assert }) => {
    const registry = new DashkitRegistry()
    assert.throws(
      () =>
        registry.dashboard([
          stat('Drafts', async () => 1),
          stat('Published', async () => 2).key('drafts'),
        ]),
      'Dashkit: widgets "Drafts" and "Published" both use the key "drafts".'
    )
    assert.isUndefined(registry.registeredDashboard())
  })

  test('does not run a value closure until every visible() check has finished, and skips a hidden widget', async ({
    assert,
  }) => {
    const order: string[] = []
    const gate = deferred()
    const waiting = stat('Waiting', async () => {
      order.push('value:waiting')
      return 1
    }).visible(async () => {
      order.push('visible:waiting:start')
      await gate.promise
      order.push('visible:waiting:end')
      return true
    })
    const ready = stat('Ready', async () => {
      order.push('value:ready')
      return 2
    }).visible(() => {
      order.push('visible:ready')
      return true
    })
    const hidden = stat('Hidden', async () => {
      order.push('value:hidden')
      return 3
    }).visible(() => {
      order.push('visible:hidden')
      return false
    })

    const pending = resolveDashboard([waiting, ready, hidden], fakeCtx())
    gate.resolve()
    const schema = await pending

    const firstValue = order.findIndex((entry) => entry.startsWith('value:'))
    const lastVisible = order.findLastIndex((entry) => entry.startsWith('visible:'))
    assert.isAbove(firstValue, lastVisible)
    assert.notInclude(order, 'value:hidden')
    assert.deepEqual(
      schema.widgets.map((widget) => widget.key),
      ['waiting', 'ready']
    )
  })

  test('a throwing visible() hides the widget and does not run its closure', async ({ assert }) => {
    const logs: Array<{ err: unknown; widget: string; message: string }> = []
    let calls = 0
    const marker = 'policy-token-secret'
    const schema = await resolveDashboard(
      [
        stat('Secret', async () => {
          calls += 1
          return 1
        }).visible(() => {
          throw new Error(marker)
        }),
        stat('Shown', async () => 4),
      ],
      fakeCtx(logs)
    )

    assert.equal(calls, 0)
    assert.deepEqual(
      schema.widgets.map((widget) => widget.key),
      ['shown']
    )
    assert.notInclude(JSON.stringify(schema), marker)
    const logged = logs[0]?.err
    if (!(logged instanceof Error)) throw new Error('expected the visibility error to be logged')
    assert.include(logged.message, marker)
  })

  test('a widget that times out is an error and the widget beside it still resolves', async ({
    assert,
  }) => {
    const logs: Array<{ err: unknown; widget: string; message: string }> = []
    const schema = await resolveDashboard(
      [
        stat('Slow', () => new Promise(() => {})).timeout(30),
        stat('Fast', async () => 7),
      ],
      fakeCtx(logs)
    )

    assert.deepEqual(schema.widgets[0]?.state, { status: 'error' })
    assert.deepEqual(schema.widgets[1]?.state, { status: 'ok', value: 7 })
    assert.notInclude(JSON.stringify(schema), 'timed out')
    const logged = logs[0]?.err
    if (!(logged instanceof Error)) throw new Error('expected the timeout to be logged')
    assert.include(logged.message, 'timed out')
  })

  test('a return that is not a finite number or a string is an error, including a Lucid count() row', async ({
    assert,
  }) => {
    const schema = await resolveDashboard(
      [
        stat('Drafts', async () => [{ $extras: { total: 3 } }] as unknown as number),
        stat('Broken', async () => Number.POSITIVE_INFINITY),
        stat('Count', async () => '3'),
      ],
      fakeCtx()
    )

    assert.deepEqual(schema.widgets[0]?.state, { status: 'error' })
    assert.deepEqual(schema.widgets[1]?.state, { status: 'error' })
    assert.deepEqual(schema.widgets[2]?.state, { status: 'ok', value: '3' })
    assert.notInclude(JSON.stringify(schema), '$extras')
  })

  test('GET :prefix renders an empty dashboard when the user can see no nav entry', async ({
    assert,
  }) => {
    const registry = new DashkitRegistry()
    let rendered: { component: string; props: Record<string, unknown> } | undefined
    const ctx = {
      logger: { error() {} },
      inertia: {
        render(component: string, props: Record<string, unknown>) {
          rendered = { component, props }
        },
      },
      response: {
        redirect() {
          throw new Error('unexpected redirect')
        },
        forbidden() {
          throw new Error('unexpected 403')
        },
      },
    } as unknown as HttpContext

    await handleDashboard(ctx, registry)

    if (!rendered) throw new Error('dashboard was not rendered')
    assert.equal(rendered.component, 'dashkit/dashboard')
    assert.deepEqual(rendered.props.dashboard, {
      widgets: [],
      empty: 'Nothing is available yet.',
    })
    const nav = rendered.props.nav as { items: unknown[] }
    assert.deepEqual(nav.items, [])
  })
})

test.group('dashboard nav', () => {
  test('the Dashboard item is pinned first and active only on an exact match', async ({
    assert,
  }) => {
    const nav = await buildNav(
      [
        {
          label: 'Posts',
          url: '/admin/posts',
          nav: { sort: -1 },
          registrationIndex: 0,
        },
      ],
      { brand: 'Dashkit Demo', dashboardUrl: '/admin' }
    )

    assert.deepEqual(nav.items[0], { label: 'Dashboard', url: '/admin', exact: true })
    assert.deepEqual(
      nav.items.map((item) => item.label),
      ['Dashboard', 'Posts']
    )

    const dashboard = nav.items[0]!
    const posts = nav.items[1]!
    assert.isTrue(isNavItemActive('/admin', dashboard))
    assert.isTrue(isNavItemActive('/admin?tab=1', dashboard))
    assert.isFalse(isNavItemActive('/admin/posts', dashboard))
    assert.isFalse(isNavItemActive('/admin/posts/7/edit', dashboard))
    assert.isTrue(isNavItemActive('/admin/posts', posts))
    assert.isTrue(isNavItemActive('/admin/posts/7/edit', posts))
    assert.isTrue(isNavItemActive('/admin/posts?filter[status][]=draft', posts))
    assert.isFalse(isNavItemActive('/admin', posts))
  })
})
