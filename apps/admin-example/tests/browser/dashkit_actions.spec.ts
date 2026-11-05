import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit actions (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('changeAuthor modal action, then delete action from the edit page', async ({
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
    const post = await Post.create({
      title: 'Action target',
      body: null,
      status: 'draft',
      publishedAt: null,
      authorId: null,
    })

    await browserContext.loginAs(admin)
    const page = await visit(`/admin/posts/${post.id}/edit`)

    // modal form action: pick a new author inside the dialog
    await page.getByRole('button', { name: 'Change author' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.waitFor()
    await dialog.locator('#authorId').click()
    // The comments relation manager also has a "Search…" box. The author
    // picker is the cmdk input inside the portaled popover.
    const picker = page.locator('[data-slot="popover-content"]')
    await picker.locator('[cmdk-input]').fill('jo')
    await picker.getByRole('option', { name: 'Jordan Vaz' }).click()
    await dialog.getByRole('button', { name: 'Change author' }).click()

    // handler ran: toast, and the edit form shows the new author without another reload
    await page.getByText('Author updated').waitFor()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page.locator('#authorId').filter({ hasText: 'Jordan Vaz' }).waitFor()
    await post.refresh()
    assert.equal(post.authorId, jordan.id)

    // confirm action: delete from the edit page header, redirect to index
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByRole('alertdialog').waitFor()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()
    await page.waitForURL(/\/admin\/posts$/)

    // the toast must survive the redirect (layouts may dismiss toasts on URL change)
    await page.getByText('Post deleted').waitFor()

    assert.isNull(await Post.find(post.id))
  })
})
