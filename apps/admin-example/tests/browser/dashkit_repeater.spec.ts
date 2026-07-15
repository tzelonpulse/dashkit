import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit repeater (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('add, fill, reorder and remove rows — clean array persists', async ({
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
      title: 'Blocky',
      body: null,
      status: 'draft',
      publishedAt: null,
      blocks: [],
    })

    await browserContext.loginAs(admin)
    const page = await visit(`/admin/posts/${post.id}/edit`)

    // two rows via the Add button
    await page.getByRole('button', { name: 'Add' }).click()
    await page.getByRole('button', { name: 'Add' }).click()

    const headings = page.locator('#heading')
    assert.equal(await headings.count(), 2)

    // fill row fields — each row's inputs are scoped to its own values
    // (#body nth(0) is the MAIN form's body field; row bodies start at nth(1))
    await headings.nth(0).fill('First block')
    await page.locator('#body').nth(1).fill('First body')
    await headings.nth(1).fill('Second block')

    await page.locator('#type').nth(0).click()
    await page.getByRole('option', { name: 'Quote' }).click()
    await page.locator('#type').nth(1).click()
    await page.getByRole('option', { name: 'Text' }).click()

    // reorder: move the second row up
    await page.getByRole('button', { name: '↑' }).nth(1).click()
    assert.equal(await headings.nth(0).inputValue(), 'Second block')

    await page.getByRole('button', { name: 'Save' }).click()
    await page.waitForLoadState('networkidle')

    await post.refresh()
    assert.deepEqual(
      post.blocks.map((block) => block.heading),
      ['Second block', 'First block']
    )
    assert.equal(post.blocks[1].body, 'First body')

    // remove the first row and save again
    await page.getByRole('button', { name: 'Remove' }).nth(0).click()
    await page.getByRole('button', { name: 'Save' }).click()
    await page.waitForLoadState('networkidle')

    await post.refresh()
    assert.deepEqual(
      post.blocks.map((block) => block.heading),
      ['First block']
    )
  })
})
