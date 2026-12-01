import { readFile, rm } from 'node:fs/promises'
import { test } from '@japa/runner'
import { allowConsole } from '#tests/helpers/console_guard'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import ace from '@adonisjs/core/services/ace'
import { stat, type DashboardSchema, type StatWidgetDef } from '@tzelonpulse/dashkit'
import dashkit from '@tzelonpulse/dashkit/services/main'
import { demoWidgets } from '#admin/dashboard'
import Post from '#models/post'
import User from '#models/user'

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

function installDashboard(widgets: readonly StatWidgetDef[]) {
  dashkit.clearDashboard()
  dashkit.dashboard(widgets)
}

function restoreDemoDashboard() {
  dashkit.clearDashboard()
  dashkit.dashboard(demoWidgets)
}

function okNumber(widget: DashboardSchema['widgets'][number] | undefined): number {
  if (!widget || widget.state.status !== 'ok') return Number.NaN
  return Number(widget.state.value)
}

test.group('Dashkit dashboard', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('resolves a Lucid count and an ApiSource count', async ({ client, assert }) => {
    const admin = await createAdmin()
    await Post.createMany([
      { title: 'Waiting draft', body: null, status: 'draft', publishedAt: null },
      { title: 'Second draft', body: null, status: 'draft', publishedAt: null },
      { title: 'Live post', body: null, status: 'published', publishedAt: null },
    ])

    const upstream = (await (await fetch(`${process.env.API_EXAMPLE_URL}?limit=1`)).json()) as {
      total: number
    }

    const response = await client.get('/admin').withInertia().loginAs(admin)
    response.assertStatus(200)
    response.assertInertiaComponent('dashkit/dashboard')

    const props = response.inertiaProps as {
      dashboard: DashboardSchema
      nav: { items: Array<{ label: string; url: string; exact?: boolean }> }
    }
    const byKey = Object.fromEntries(props.dashboard.widgets.map((widget) => [widget.key, widget]))

    assert.equal(byKey.drafts?.label, 'Drafts')
    assert.equal(byKey.drafts?.description, 'Waiting for review')
    assert.equal(byKey.drafts?.url, '/admin/posts?filter[status][]=draft')
    assert.equal(okNumber(byKey.drafts), 2)

    assert.equal(byKey.published?.url, '/admin/posts?filter[status][]=published')
    assert.equal(okNumber(byKey.published), 1)

    assert.equal(byKey.products?.url, '/admin/products')
    assert.deepEqual(byKey.products?.state, { status: 'ok', value: upstream.total })

    assert.deepEqual(props.nav.items[0], { label: 'Dashboard', url: '/admin', exact: true })
  })

  test('a failing widget stays an error card and its message is not in the response', async ({
    client,
    assert,
    cleanup,
  }) => {
    const marker = 'db-password-hunter2-widget'
    installDashboard([
      stat('Drafts', async () => 4),
      stat('Broken', async () => {
        throw new Error(marker)
      }),
    ])
    cleanup(restoreDemoDashboard)

    const admin = await createAdmin()
    const response = await client.get('/admin').withInertia().loginAs(admin)
    response.assertStatus(200)

    const dashboard = (response.inertiaProps as { dashboard: DashboardSchema }).dashboard
    assert.deepEqual(dashboard.widgets[0]?.state, { status: 'ok', value: 4 })
    assert.deepEqual(dashboard.widgets[1]?.state, { status: 'error' })
    assert.notInclude(JSON.stringify(response.body()), marker)
  })

  test('a hidden widget is absent from the schema', async ({ client, assert, cleanup }) => {
    let calls = 0
    installDashboard([
      stat('Shown', async () => 3),
      stat('Hidden', async () => {
        calls += 1
        return 9
      }).visible(() => false),
    ])
    cleanup(restoreDemoDashboard)

    const admin = await createAdmin()
    const response = await client.get('/admin').withInertia().loginAs(admin)
    response.assertStatus(200)

    const dashboard = (response.inertiaProps as { dashboard: DashboardSchema }).dashboard
    assert.deepEqual(
      dashboard.widgets.map((widget) => widget.key),
      ['shown']
    )
    assert.equal(calls, 0)
  })

  test('GET /admin redirects to the first visible nav item when no dashboard is registered', async ({
    client,
    assert,
    cleanup,
  }) => {
    dashkit.clearDashboard()
    cleanup(restoreDemoDashboard)

    const admin = await createAdmin()
    const response = await client.get('/admin').loginAs(admin).redirects(0)
    response.assertStatus(302)
    response.assertHeader('location', '/admin/posts')

    const posts = await client.get('/admin/posts').withInertia().loginAs(admin)
    const labels = (posts.inertiaProps as { nav: { items: Array<{ label: string }> } }).nav.items.map(
      (item) => item.label
    )
    assert.notInclude(labels, 'Dashboard')
    assert.equal(labels[0], 'Posts')
  })

  test('GET /admin renders an empty dashboard when the user can see no nav entries', async ({
    client,
    assert,
    cleanup,
  }) => {
    const resources = dashkit.all()
    const pages = dashkit.pages()
    const resourceAuthorize = resources.map((resource) => resource.authorize)
    const pageAuthorize = pages.map((page) => page.authorize)
    dashkit.clearDashboard()
    for (const resource of resources) resource.authorize = () => false
    for (const page of pages) page.authorize = () => false
    cleanup(() => {
      resources.forEach((resource, index) => {
        resource.authorize = resourceAuthorize[index]
      })
      pages.forEach((page, index) => {
        page.authorize = pageAuthorize[index]
      })
      restoreDemoDashboard()
    })

    const admin = await createAdmin()
    const response = await client.get('/admin').withInertia().loginAs(admin)
    response.assertStatus(200)
    response.assertInertiaComponent('dashkit/dashboard')

    const props = response.inertiaProps as {
      dashboard: DashboardSchema
      nav: { items: unknown[] }
    }
    assert.equal(props.dashboard.empty, 'Nothing is available yet.')
    assert.deepEqual(props.dashboard.widgets, [])
    assert.deepEqual(props.nav.items, [])
  })
})

test.group('make:dashkit:widget', () => {
  test('writes the stat stub and refuses to overwrite it', async ({ assert, cleanup }) => {
    allowConsole(/already exists/)
    const widgetPath = app.makePath('app/admin/widgets/draft_posts_widget.ts')
    await rm(widgetPath, { force: true })
    cleanup(() => rm(widgetPath, { force: true }))

    const created = await ace.exec('make:dashkit:widget', ['DraftPosts'])
    assert.notEqual(created.exitCode, 1)
    const source = await readFile(widgetPath, 'utf8')
    assert.include(source, "from '@tzelonpulse/dashkit'")
    assert.include(source, 'export const draftPostsWidget = stat(')
    assert.include(source, "stat('Draft Posts'")
    assert.include(source, ".count('* as total')")
    assert.include(source, 'row.$extras.total')

    const again = await ace.exec('make:dashkit:widget', ['DraftPosts'])
    assert.equal(again.exitCode, 1)
    assert.equal(await readFile(widgetPath, 'utf8'), source)
  })
})
