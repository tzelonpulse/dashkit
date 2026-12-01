import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Comment from '#models/comment'
import Post from '#models/post'
import User from '#models/user'

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

test.group('Dashkit table empty states (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('AC1: the unfiltered empty state shows the heading, description, icon, and New', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await createAdmin()
    await browserContext.loginAs(admin)

    const page = await visit('/admin/posts?filter[visibility]=')
    const empty = page.getByRole('region', { name: 'No posts yet' })
    await empty.getByRole('heading', { name: 'No posts yet' }).waitFor()
    await empty.getByText('Write your first post to get started.').waitFor()
    await empty.locator('svg').waitFor()
    assert.equal(await empty.getByRole('img').count(), 0)
    const create = empty.getByRole('link', { name: 'New' })
    await create.waitFor()
    assert.equal(await create.getAttribute('href'), '/admin/posts/create')
  })

  test('AC2: the view page relation table shows no New button', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Lonely',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })
    await browserContext.loginAs(admin)

    const page = await visit(`/admin/posts/${post.id}`)
    const empty = page.getByRole('region', { name: 'No comments yet' })
    await empty.getByRole('heading', { name: 'No comments yet' }).waitFor()
    assert.equal(await empty.getByRole('link', { name: 'New' }).count(), 0)
    assert.equal(await page.getByRole('link', { name: 'New' }).count(), 0)
  })

  test('the filtered empty state shows Clear filters and hides the custom copy', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await createAdmin()
    await browserContext.loginAs(admin)

    const page = await visit('/admin/posts')
    const empty = page.getByRole('region', { name: 'No posts match your filters' })
    await empty.getByRole('heading', { name: 'No posts match your filters' }).waitFor()
    await empty.getByRole('button', { name: 'Clear filters' }).waitFor()
    assert.equal(await empty.getByRole('link', { name: 'New' }).count(), 0)
    assert.equal(await page.getByText('Write your first post to get started.').count(), 0)
    await page.getByRole('link', { name: 'New' }).waitFor()
  })

  test('AC3: Clear filters on the index drops search and filters', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await createAdmin()
    await Post.create({
      title: 'Still here',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })
    await browserContext.loginAs(admin)

    const page = await visit('/admin/posts?q=nomatch&filter[status][]=published')
    const empty = page.getByRole('region', { name: 'No posts match your filters' })
    await empty.getByRole('button', { name: 'Clear filters' }).click()
    await page.waitForURL(
      (url) => !url.search.includes('nomatch') && !url.search.includes('q=') && !url.search.includes('published')
    )
    await page.getByRole('cell', { name: 'Still here' }).waitFor()
    assert.equal(await page.getByPlaceholder('Search…').inputValue(), '')
  })

  test('Reset filters keeps an active search', async ({ visit, browserContext, assert }) => {
    const admin = await createAdmin()
    await Post.create({
      title: 'Still here',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })
    await browserContext.loginAs(admin)

    const page = await visit('/admin/posts?q=still&filter[status][]=published')
    await page.getByRole('region', { name: 'No posts match your filters' }).waitFor()
    await page.getByRole('button', { name: 'Reset filters' }).click()
    await page.waitForURL(
      (url) => url.search.includes('q=still') && !url.search.includes('published')
    )
    await page.getByRole('cell', { name: 'Still here' }).waitFor()
    assert.match(page.url(), /q=still/)
    assert.equal(await page.getByPlaceholder('Search…').inputValue(), 'still')
  })

  test('an embedded relation table with no rows links New at the relation create URL', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Owner',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })
    await browserContext.loginAs(admin)

    const page = await visit(`/admin/posts/${post.id}/edit`)
    const empty = page.getByRole('region', { name: 'No comments yet' })
    await empty.getByText('Be the first to comment.').waitFor()
    await empty.locator('svg').waitFor()
    assert.equal(await empty.getByRole('img').count(), 0)
    const create = empty.getByRole('link', { name: 'New' })
    await create.waitFor()
    assert.equal(
      await create.getAttribute('href'),
      `/admin/posts/${post.id}/relations/comments/create`
    )
  })

  test('AC3: Clear filters on a relation table drops the rel search', async ({
    visit,
    browserContext,
  }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Owner',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })
    await Comment.create({
      authorName: 'Ada',
      body: 'Already here',
      status: 'pending',
      postId: post.id,
    })
    await browserContext.loginAs(admin)

    const page = await visit(`/admin/posts/${post.id}/edit?relation=comments&rel[q]=nomatch`)
    const empty = page.getByRole('region', { name: 'No comments match your search' })
    await empty.getByRole('button', { name: 'Clear filters' }).click()
    await page.waitForURL((url) => !url.search.includes('nomatch'))
    await page.getByRole('table').getByText('Already here').waitFor()
  })

  test('Clear filters on an embedded table reloads only relations', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Owner',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })
    await Comment.create({
      authorName: 'Ada',
      body: 'Already here',
      status: 'pending',
      postId: post.id,
    })
    await browserContext.loginAs(admin)

    const page = await visit(`/admin/posts/${post.id}/edit?relation=comments&rel[q]=nomatch`)
    const title = page.locator('#title')
    await title.waitFor()
    await title.fill('Unsaved title')
    const partials: string[] = []
    page.on('request', (request) => {
      const header = request.headers()['x-inertia-partial-data']
      if (header) partials.push(header)
    })

    await page.getByRole('button', { name: 'Clear filters' }).click()
    await page.waitForURL((url) => !url.search.includes('nomatch'))
    await page.getByRole('table').getByText('Already here').waitFor()
    assert.equal(await title.inputValue(), 'Unsaved title')
    assert.include(partials, 'relations')
    assert.notInclude(partials.join(','), 'schema')
  })
})
