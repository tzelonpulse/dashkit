import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit form (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('renders the schema-driven form and saves changes', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const post = await Post.create({
      title: 'Hello',
      body: 'World',
      status: 'draft',
      publishedAt: null,
    })

    await browserContext.loginAs(admin)

    const page = await visit(`/admin/posts/${post.id}/edit`)

    // Schema-driven render: fields come from the FormSchema, not hand-written React
    assert.equal(await page.locator('#title').inputValue(), 'Hello')
    assert.equal(await page.locator('#body').inputValue(), 'World')
    // Server-computed visibility: draft post → publish date not rendered
    assert.equal(await page.locator('#publishedAt').count(), 0)

    await page.locator('#title').fill('Hello from the browser')
    await page.getByRole('button', { name: 'Save' }).click()
    // success flash renders as a toast after the redirect
    await page.getByText('Post saved').waitFor()
    await page.waitForLoadState('networkidle')

    await post.refresh()
    assert.equal(post.title, 'Hello from the browser')
  })

  test('reactive select reveals the publish date without a page visit', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const post = await Post.create({
      title: 'Reactive',
      body: null,
      status: 'draft',
      publishedAt: null,
    })

    await browserContext.loginAs(admin)
    const page = await visit(`/admin/posts/${post.id}/edit`)

    assert.equal(await page.locator('#publishedAt').count(), 0)

    // status is in meta.reloadOn → picking Published triggers the partial
    // reload and the server-computed schema now shows the date field
    await page.locator('#status').click()
    await page.getByRole('option', { name: 'Published' }).click()
    await page.locator('#publishedAt').waitFor({ state: 'visible' })

    // local state survived the schema swap
    assert.equal(await page.locator('#title').inputValue(), 'Reactive')

    await page.locator('#publishedAt').fill('2026-08-01T09:00')
    await page.getByRole('button', { name: 'Save' }).click()
    await page.waitForLoadState('networkidle')

    await post.refresh()
    assert.equal(post.status, 'published')
    assert.equal(post.publishedAt?.toFormat("yyyy-MM-dd'T'HH:mm"), '2026-08-01T09:00')
  })
})
