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
    await page.waitForLoadState('networkidle')

    await post.refresh()
    assert.equal(post.title, 'Hello from the browser')
  })
})
