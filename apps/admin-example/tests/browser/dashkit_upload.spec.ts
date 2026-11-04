import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

const FIXTURE = new URL('../fixtures/pixel.png', import.meta.url).pathname

test.group('Dashkit file upload (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('pick a cover image, save, and see it served on reload', async ({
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
      title: 'Covered',
      body: null,
      status: 'draft',
      publishedAt: null,
      coverImage: null,
    })

    await browserContext.loginAs(admin)
    const page = await visit(`/admin/posts/${post.id}/edit`)

    // pick → immediate out-of-band upload → preview appears (temp url)
    await page.locator('#coverImage').setInputFiles(FIXTURE)
    await page.locator(`img[alt="Cover image"]`).waitFor()
    assert.match(
      (await page.locator('img[alt="Cover image"]').getAttribute('src')) ?? '',
      /\/admin\/uploads\/upl_/
    )

    await page.getByRole('button', { name: 'Save' }).click()
    await page.waitForLoadState('networkidle')

    await post.refresh()
    assert.match(post.coverImage!, /^posts\//)

    // fresh reload: preview now comes from the permanent files endpoint
    await page.reload()
    await page.waitForLoadState('networkidle')
    assert.match(
      (await page.locator('img[alt="Cover image"]').getAttribute('src')) ?? '',
      /\/admin\/files\/posts\//
    )
  })
})
