import { test } from '@japa/runner'
import { allowConsole } from '#tests/helpers/console_guard'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'

async function createUser(email: string, fullName: string) {
  return User.create({
    fullName,
    email,
    password: 'secret-password',
  })
}

test.group('Dashkit custom pages (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('an admin opens Settings from the sidebar', async ({ visit, browserContext, assert }) => {
    const admin = await createUser('admin@example.com', 'Admin')
    await browserContext.loginAs(admin)

    const page = await visit('/admin/posts')
    const sidebar = page.locator('aside')
    await sidebar.getByRole('link', { name: 'Settings' }).click()
    await page.waitForURL(/\/admin\/settings$/)

    await page.getByRole('heading', { name: 'Settings' }).waitFor()
    await page.getByText('Workspace preferences').waitFor()
    await page.getByText('Site name: Dashkit Demo').waitFor()
    assert.include(await page.title(), 'Settings')

    const settingsLink = page.locator('aside').getByRole('link', { name: 'Settings' })
    assert.isTrue(
      ((await settingsLink.getAttribute('class')) ?? '').split(/\s+/).includes('bg-sidebar-accent')
    )
  })

  test('a non-admin does not see Settings and the URL is forbidden', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const editor = await createUser('editor@example.com', 'Editor')
    await browserContext.loginAs(editor)
    allowConsole(/status of 403/)

    const page = await visit('/admin/posts')
    await page.locator('aside').getByRole('link', { name: 'Posts' }).waitFor()
    assert.equal(await page.locator('aside').getByRole('link', { name: 'Settings' }).count(), 0)

    const response = await page.goto(
      `http://localhost:${new URL(page.url()).port}/admin/settings`
    )
    assert.equal(response?.status(), 403)
  })
})
