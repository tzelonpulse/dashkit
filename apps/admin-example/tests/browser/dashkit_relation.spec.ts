import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit relation-select (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('search, pick an author, save — and see the name on reload', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const jordan = await User.create({
      fullName: 'Jordan Vaz',
      email: 'jordan@example.com',
      password: 'x',
    })
    await User.create({ fullName: 'Sam Rivera', email: 'sam@example.com', password: 'x' })
    const post = await Post.create({
      title: 'Needs an author',
      body: null,
      status: 'draft',
      publishedAt: null,
      authorId: null,
    })

    await browserContext.loginAs(admin)
    const page = await visit(`/admin/posts/${post.id}/edit`)

    // no author yet — placeholder shows
    await page.locator('#authorId').waitFor()
    assert.match(await page.locator('#authorId').innerText(), /Select…/)

    // open, type into the command input, options come from the rel endpoint
    await page.locator('#authorId').click()
    // The comments relation manager also has a "Search…" box. The author
    // picker is the cmdk input inside the portaled popover.
    const picker = page.locator('[data-slot="popover-content"]')
    await picker.locator('[cmdk-input]').fill('jo')
    await picker.getByRole('option', { name: 'Jordan Vaz' }).waitFor()
    await picker.getByRole('option', { name: 'Jordan Vaz' }).click()

    assert.match(await page.locator('#authorId').innerText(), /Jordan Vaz/)

    await page.getByRole('button', { name: 'Save' }).click()
    await page.waitForLoadState('networkidle')

    await post.refresh()
    assert.equal(post.authorId, jordan.id)

    // server pre-resolved valueLabel: first paint shows the name, not the id
    assert.match(await page.locator('#authorId').innerText(), /Jordan Vaz/)
  })
})
