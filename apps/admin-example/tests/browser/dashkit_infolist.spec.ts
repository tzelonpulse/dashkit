import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit infolist (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('view page renders formatted entries, not inputs; Edit navigates', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const author = await User.create({
      fullName: 'Jordan Vaz',
      email: 'jordan@example.com',
      password: 'x',
    })
    const post = await Post.create({
      title: 'Viewable post',
      body: 'Multi-line\nbody text.',
      status: 'published',
      publishedAt: null,
      authorId: author.id,
      blocks: [{ type: 'quote', heading: 'Intro block', body: 'Quoted.' }],
    })

    await browserContext.loginAs(admin)
    const page = await visit(`/admin/posts/${post.id}`)

    // entries, not inputs: values render as text. Scope to the infolist —
    // the comments relation manager has its own search input.
    await page.getByText('Viewable post', { exact: true }).waitFor()
    const infolist = page.locator('[data-slot="infolist"]')
    assert.equal(await infolist.locator('input, textarea').count(), 0)

    // select entry shows the option LABEL as a badge, not the raw value
    await page.getByText('Published', { exact: true }).waitFor()

    // relation entry shows the resolved name, never the id
    await page.getByText('Jordan Vaz').waitFor()

    // repeater entry renders row cards: itemLabel title + the heading entry
    await page.getByText('Intro block').first().waitFor()
    assert.equal(await page.getByText('Intro block').count(), 2)
    await page.getByText('Quoted.').waitFor()

    // no Save button in view mode; Edit navigates to the form
    assert.equal(await page.getByRole('button', { name: 'Save' }).count(), 0)
    await page.getByRole('link', { name: 'Edit', exact: true }).click()
    await page.waitForURL(/\/admin\/posts\/\d+\/edit$/)
    assert.equal(await page.locator('#title').inputValue(), 'Viewable post')
  })
})
