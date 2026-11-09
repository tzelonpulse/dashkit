import { test } from '@japa/runner'
import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import { handleIndex } from '../src/controllers/handlers.ts'
import { navProps } from '../src/controllers/handler_context.ts'
import {
  DashkitRegistry,
  definePage,
  defineResource,
  type DataSource,
} from '../src/index.ts'

function makeResource(name: string, nav?: Parameters<typeof defineResource>[0]['nav']) {
  return defineResource({
    name,
    source: {} as DataSource,
    transformer: (record) => record as Record<string, unknown>,
    validator: vine.object({}),
    form: () => [],
    nav,
  })
}

test.group('definePage', () => {
  test('slug, heading, and component come from the title', ({ assert }) => {
    const settings = definePage({ title: 'Settings', component: 'admin/settings' })
    assert.equal(settings.kind, 'page')
    assert.equal(settings.slug, 'settings')
    assert.equal(settings.heading, 'Settings')
    assert.equal(settings.title, 'Settings')

    const site = definePage({ title: 'Site Settings', component: 'admin/site-settings' })
    assert.equal(site.slug, 'site-settings')
    assert.equal(site.heading, 'Site Settings')
  })

  test('a slug that is not kebab-case throws at definition', ({ assert }) => {
    assert.throws(
      () => definePage({ title: 'Settings', slug: 'Site Settings', component: 'admin/settings' }),
      'definePage: slug "Site Settings" must be kebab-case.'
    )
  })
})

test.group('page registry', () => {
  test('get, has, and all stay resource-only', ({ assert }) => {
    const registry = new DashkitRegistry()
    const posts = makeResource('posts')
    const settings = definePage({ title: 'Settings', component: 'admin/settings' })
    registry.register([posts, settings])

    assert.isTrue(registry.has('posts'))
    assert.isFalse(registry.has('settings'))
    assert.deepEqual(
      registry.all().map((resource) => resource.name),
      ['posts']
    )
    assert.equal(registry.page('settings')?.slug, 'settings')
    assert.isUndefined(registry.page('missing'))
    assert.deepEqual(
      registry.pages().map((page) => page.slug),
      ['settings']
    )
    assert.throws(() => registry.get('settings'), /unknown resource "settings"/)
  })

  test('a page and a resource cannot share a slug', ({ assert }) => {
    const registry = new DashkitRegistry()
    registry.register([makeResource('posts')])
    assert.throws(
      () => registry.register([definePage({ title: 'Posts', slug: 'posts', component: 'admin/posts' })]),
      'Dashkit: cannot register page "posts" because resource "posts" is already registered.'
    )

    const other = new DashkitRegistry()
    other.register([definePage({ title: 'Settings', component: 'admin/settings' })])
    assert.throws(
      () => other.register([makeResource('settings')]),
      'Dashkit: cannot register resource "settings" because page "settings" is already registered.'
    )
  })

  test('a second page with the same slug throws', ({ assert }) => {
    const registry = new DashkitRegistry()
    registry.register([definePage({ title: 'Settings', component: 'admin/settings' })])
    assert.throws(
      () => registry.register([definePage({ title: 'Settings', component: 'admin/other' })]),
      'Dashkit: cannot register page "settings" because page "settings" is already registered.'
    )
  })

  test('uploads and files are reserved page slugs', ({ assert }) => {
    const registry = new DashkitRegistry()
    assert.throws(
      () => registry.register([definePage({ title: 'Uploads', slug: 'uploads', component: 'x' })]),
      'Dashkit: cannot register page "uploads" because "uploads" is reserved.'
    )
    assert.throws(
      () => registry.register([definePage({ title: 'Files', slug: 'files', component: 'x' })]),
      'Dashkit: cannot register page "files" because "files" is reserved.'
    )
  })

  test('a second resource with the same name throws', ({ assert }) => {
    const registry = new DashkitRegistry()
    registry.register([makeResource('posts')])
    assert.throws(
      () => registry.register([makeResource('posts')]),
      'Dashkit: cannot register resource "posts" because resource "posts" is already registered.'
    )
  })
})

test.group('page url', () => {
  test('url() throws before the page is registered', ({ assert }) => {
    const page = definePage({ title: 'Settings', component: 'admin/settings' })
    assert.throws(
      () => page.url(),
      'Dashkit: page "settings" is not registered. Register it before calling url().'
    )
  })

  test('url() reads the panel prefix when it is called', ({ assert }) => {
    const page = definePage({ title: 'Settings', component: 'admin/settings' })
    const registry = new DashkitRegistry()
    registry.register([page])

    assert.equal(page.url(), '/admin/settings')
    assert.equal(page.url({}), '/admin/settings')

    registry.prefix = '/panel'
    assert.equal(page.url(), '/panel/settings')
    assert.equal(page.url({ tab: 'billing' }), '/panel/settings?tab=billing')
  })
})

test.group('page nav and handler', () => {
  test('nav sorts resources and pages by registrationIndex, with one sort override', async ({
    assert,
  }) => {
    const registry = new DashkitRegistry()
    registry.brand = 'Dashkit Demo'
    registry.register([
      makeResource('posts'),
      definePage({ title: 'Settings', component: 'admin/settings' }),
      makeResource('comments', { sort: -1 }),
    ])

    const { nav } = await navProps(registry, {} as HttpContext)
    assert.deepEqual(
      nav.items.map((item) => item.label),
      ['Comments', 'Posts', 'Settings']
    )
    assert.deepEqual(nav.items[2], { label: 'Settings', url: '/admin/settings' })
  })

  test('handleIndex renders the page and calls authorize once', async ({ assert }) => {
    let calls = 0
    const page = definePage({
      title: 'Settings',
      component: 'admin/settings',
      authorize: () => {
        calls += 1
        return true
      },
      props: () => ({ siteName: 'Demo' }),
    })
    const registry = new DashkitRegistry()
    registry.register([page])

    let rendered: { component: string; props: Record<string, unknown> } | undefined
    const ctx = {
      params: { resource: 'settings' },
      inertia: {
        render(component: string, props: Record<string, unknown>) {
          rendered = { component, props }
        },
      },
      response: {
        forbidden() {
          throw new Error('unexpected 403')
        },
      },
    } as unknown as HttpContext

    await handleIndex(ctx, registry)

    assert.equal(calls, 1)
    if (!rendered) throw new Error('page was not rendered')
    const props = rendered.props
    assert.equal(rendered.component, 'admin/settings')
    assert.deepEqual(props.page, {
      slug: 'settings',
      url: '/admin/settings',
      title: 'Settings',
      heading: 'Settings',
    })
    assert.equal(props.siteName, 'Demo')
    assert.deepEqual(
      (props.nav as { items: Array<{ label: string }> }).items.map((item) => item.label),
      ['Settings']
    )
  })

  test('props() cannot return page or nav', async ({ assert }) => {
    for (const key of ['page', 'nav'] as const) {
      const registry = new DashkitRegistry()
      registry.register([
        definePage({
          title: 'Settings',
          slug: key === 'page' ? 'settings' : 'other',
          component: 'admin/settings',
          props: () => ({ [key]: 'overwrite' }),
        }),
      ])
      const ctx = {
        params: { resource: key === 'page' ? 'settings' : 'other' },
        inertia: { render() {} },
        response: { forbidden() {} },
      } as unknown as HttpContext

      await assert.rejects(
        () => handleIndex(ctx, registry),
        `definePage("${key === 'page' ? 'settings' : 'other'}"): props() returned "${key}", which dashkit sets on the page.`
      )
    }
  })
})
