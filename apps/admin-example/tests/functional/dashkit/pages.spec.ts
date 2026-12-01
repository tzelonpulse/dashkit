import { readFile, rm } from 'node:fs/promises'
import { test } from '@japa/runner'
import { allowConsole } from '#tests/helpers/console_guard'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import ace from '@adonisjs/core/services/ace'
import { definePage } from '@tzelonpulse/dashkit'
import dashkit from '@tzelonpulse/dashkit/services/main'
import User from '#models/user'

async function createUser(email: string, fullName: string) {
  return User.create({
    fullName,
    email,
    password: 'secret-password',
  })
}

test.group('Dashkit custom pages', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('an authorized visit renders the page, the nav entry, and the loader props', async ({
    client,
    assert,
  }) => {
    const admin = await createUser('admin@example.com', 'Admin')

    const response = await client.get('/admin/settings').withInertia().loginAs(admin)
    response.assertStatus(200)
    assert.equal(response.inertiaComponent, 'admin/settings')

    const props = response.inertiaProps as {
      page: Record<string, unknown>
      siteName: string
      nav: { items: Array<{ label: string; url: string; group?: string }> }
    }
    assert.deepEqual(props.page, {
      slug: 'settings',
      url: '/admin/settings',
      title: 'Settings',
      heading: 'Settings',
      subheading: 'Workspace preferences',
    })
    assert.equal(props.siteName, 'Dashkit Demo')
    assert.deepEqual(
      props.nav.items.find((item) => item.label === 'Settings'),
      { label: 'Settings', url: '/admin/settings', group: 'System' }
    )
  })

  test('a user without access gets 403 and the page is absent from the nav', async ({
    client,
    assert,
  }) => {
    const editor = await createUser('editor@example.com', 'Editor')

    const denied = await client.get('/admin/settings').withInertia().loginAs(editor)
    denied.assertStatus(403)
    denied.assertBodyContains({ message: 'Only admins can open settings' })

    const posts = await client.get('/admin/posts').withInertia().loginAs(editor)
    posts.assertStatus(200)
    const labels = (posts.inertiaProps as { nav: { items: Array<{ label: string }> } }).nav.items.map(
      (item) => item.label
    )
    assert.notInclude(labels, 'Settings')
    assert.includeMembers(labels, ['Posts', 'Comments', 'Products'])
  })

  test('a denied page does not run its loader', async ({ client }) => {
    dashkit.register([
      definePage({
        slug: 'secret-report',
        title: 'Secret report',
        component: 'admin/secret-report',
        nav: { hidden: true },
        authorize: () => false,
        props: () => {
          throw new Error('loader should not run')
        },
      }),
    ])

    const admin = await createUser('admin@example.com', 'Admin')
    const response = await client.get('/admin/secret-report').withInertia().loginAs(admin)
    response.assertStatus(403)
    response.assertBodyContains({ message: 'Not authorized to access page "secret-report"' })
  })

  test('a page with no authorize hook is allowed', async ({ client, assert }) => {
    dashkit.register([
      definePage({
        slug: 'open-board',
        title: 'Open board',
        component: 'admin/open-board',
        nav: { hidden: true },
        props: () => ({ ready: true }),
      }),
    ])

    const editor = await createUser('editor@example.com', 'Editor')
    const response = await client.get('/admin/open-board').withInertia().loginAs(editor)
    response.assertStatus(200)
    assert.equal((response.inertiaProps as { ready?: boolean }).ready, true)
  })

  test('a hidden page stays routable and out of the menu', async ({ client, assert }) => {
    dashkit.register([
      definePage({
        slug: 'quiet-room',
        title: 'Quiet room',
        component: 'admin/quiet-room',
        nav: { hidden: true },
        props: () => ({ quiet: true }),
      }),
    ])

    const admin = await createUser('admin@example.com', 'Admin')
    const page = await client.get('/admin/quiet-room').withInertia().loginAs(admin)
    page.assertStatus(200)
    assert.equal((page.inertiaProps as { quiet?: boolean }).quiet, true)

    const posts = await client.get('/admin/posts').withInertia().loginAs(admin)
    const labels = (posts.inertiaProps as { nav: { items: Array<{ label: string }> } }).nav.items.map(
      (item) => item.label
    )
    assert.notInclude(labels, 'Quiet room')
  })

  test('an unknown resource name returns 404', async ({ client }) => {
    const admin = await createUser('admin@example.com', 'Admin')

    const response = await client.get('/admin/does-not-exist').loginAs(admin)
    response.assertStatus(404)
  })

  test('a sub-route under a page slug returns 404', async ({ client }) => {
    const admin = await createUser('admin@example.com', 'Admin')

    const create = await client.get('/admin/settings/create').loginAs(admin)
    const show = await client.get('/admin/settings/1').loginAs(admin)
    create.assertStatus(404)
    show.assertStatus(404)
  })

  test('a path under a page slug behaves like an unknown resource', async ({ client, assert }) => {
    const admin = await createUser('admin@example.com', 'Admin')

    const unknownCreate = await client.get('/admin/does-not-exist/create').loginAs(admin)
    const pageCreate = await client.get('/admin/settings/create').loginAs(admin)
    const unknownShow = await client.get('/admin/does-not-exist/1').loginAs(admin)
    const pageShow = await client.get('/admin/settings/1').loginAs(admin)

    assert.equal(unknownCreate.status(), 404)
    pageCreate.assertStatus(unknownCreate.status())
    pageShow.assertStatus(unknownShow.status())
    assert.deepEqual(pageCreate.body(), unknownCreate.body())
    assert.deepEqual(pageShow.body(), unknownShow.body())
  })
})

test.group('make:dashkit:page', (group) => {
  group.setup(() => testUtils.db().migrate())

  test('creates both files and refuses to overwrite them', async ({ assert }) => {
    allowConsole(/already exists/)
    const pagePath = app.makePath('app/admin/pages/briefing_page.ts')
    const viewPath = app.makePath('inertia/pages/admin/briefing.tsx')
    await rm(pagePath, { force: true })
    await rm(viewPath, { force: true })

    const created = await ace.exec('make:dashkit:page', ['Briefing'])
    assert.notEqual(created.exitCode, 1)
    const pageSource = await readFile(pagePath, 'utf8')
    const viewSource = await readFile(viewPath, 'utf8')
    assert.include(pageSource, "slug: 'briefing'")
    assert.include(pageSource, "from '@tzelonpulse/dashkit'")
    assert.include(viewSource, 'PanelPage')
    assert.include(viewSource, "from '@tzelonpulse/dashkit/client'")
    assert.include(viewSource, 'function Briefing')

    const again = await ace.exec('make:dashkit:page', ['Briefing'])
    assert.equal(again.exitCode, 1)
    assert.equal(await readFile(pagePath, 'utf8'), pageSource)
    assert.equal(await readFile(viewPath, 'utf8'), viewSource)

    await rm(pagePath, { force: true })
    await rm(viewPath, { force: true })
  })
})
