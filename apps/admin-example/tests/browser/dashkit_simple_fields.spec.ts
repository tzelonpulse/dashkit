import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit simple field types (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('drive toggle/checkbox/radio/checkbox-list, save, and read the view entries', async ({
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
      title: 'Settings post',
      body: null,
      status: 'draft',
      publishedAt: null,
      featured: false,
      allowComments: true,
      visibility: 'public',
      tags: [],
      internalRef: 'crm-99',
    })

    await browserContext.loginAs(admin)
    const page = await visit(`/admin/posts/${post.id}/edit`)

    await page.getByRole('tab', { name: 'Settings' }).click()
    // toggle featured ON
    await page.locator('#featured').click()
    // uncheck allow comments
    await page.locator('#allowComments').click()
    // visibility is reactive — wait for the schema reload before the next click
    const reload = page.waitForResponse(
      (response) => response.url().includes(`/admin/posts/${post.id}/edit`) && response.ok()
    )
    await page.locator('#visibility-members').click()
    await reload
    // checkbox-list: pick two tags
    await page.locator('#tags-news').click()
    await page.locator('#tags-release').click()

    await page.getByRole('button', { name: 'Save' }).click()
    await page.getByText('Post saved').waitFor()

    await post.refresh()
    assert.isTrue(post.featured)
    assert.isFalse(post.allowComments)
    assert.equal(post.visibility, 'members')
    assert.deepEqual(post.tags, ['news', 'release'])
    assert.equal(post.internalRef, 'crm-99') // hidden rode along untouched

    // the view page renders them as entries
    await page.goto(`${new URL(page.url()).origin}/admin/posts/${post.id}`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('tab', { name: 'Settings' }).click()
    await page.getByText('Members only').waitFor()
    await page.getByText('News', { exact: true }).waitFor()
    await page.getByText('Release', { exact: true }).waitFor()
    // boolean entries: featured Yes, allow comments No
    assert.equal(await page.getByText('Yes', { exact: true }).count(), 1)
    assert.equal(await page.getByText('No', { exact: true }).count(), 1)
    // hidden never displays
    assert.equal(await page.getByText('crm-99').count(), 0)
  })
})
