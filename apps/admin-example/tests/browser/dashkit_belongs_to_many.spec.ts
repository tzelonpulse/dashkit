import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import Tag from '#models/tag'
import User from '#models/user'

test.group('BelongsToMany attach and detach (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('attach a tag, see the count, then detach it', async ({ visit, browserContext, assert }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const post = await Post.create({
      title: 'Has tags',
      body: 'Body',
      status: 'draft',
      publishedAt: null,
    })
    await Tag.create({ name: 'Launch' })

    await browserContext.loginAs(admin)
    const page = await visit(`/admin/posts/${post.id}/edit`)

    await page.getByRole('tab', { name: 'Tags' }).click()
    await page.getByRole('button', { name: 'Attach' }).click()

    const dialog = page.getByRole('dialog')
    await dialog.waitFor()
    await dialog.locator('#recordIds').click()
    const picker = page.locator('[data-slot="popover-content"]')
    await picker.getByRole('option', { name: 'Launch' }).click()
    await dialog.locator('#order').fill('3')
    await dialog.getByRole('button', { name: 'Attach' }).click()

    await page.getByText('Tag attached').waitFor()
    await page.getByRole('table').getByText('Launch').waitFor()
    await page.getByRole('tab', { name: /Tags\s*1/ }).waitFor()
    assert.equal(Number((await post.related('relatedTags').query().firstOrFail()).$extras.pivot_order), 3)

    await page.getByRole('button', { name: 'Detach' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Detach' }).click()
    await page.getByText('1 tag detached').waitFor()
    await page.getByRole('table').getByText('Launch').waitFor({ state: 'hidden' })
    await page.getByRole('tab', { name: 'Tags', exact: true }).waitFor()

    assert.isNotNull(await Tag.findBy('name', 'Launch'))
    assert.lengthOf(await post.related('relatedTags').query(), 0)
  })
})
