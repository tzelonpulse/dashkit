import { mkdir } from 'node:fs/promises'
import { test } from '@japa/runner'
import { allowConsole } from '#tests/helpers/console_guard'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

async function createPost(title: string, authorId: number | null) {
  return Post.create({
    title,
    body: null,
    status: 'draft',
    publishedAt: null,
    visibility: 'public',
    authorId,
  })
}

test.group('Dashkit modal-form row actions (browser)', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  test('a validation error stays in the row action modal', async ({ visit, browserContext }) => {
    const admin = await createAdmin()
    await createPost('Needs an author', null)

    await browserContext.loginAs(admin)
    // The browser logs the 422 from the action validator. The test asserts the field error.
    allowConsole(/status of 422/)
    const page = await visit('/admin/posts')
    const row = page.getByRole('row', { name: /Needs an author/ })
    await row.getByRole('button', { name: 'Change author' }).click()

    const dialog = page.getByRole('dialog')
    await dialog.getByText('New author').waitFor()
    await dialog.getByRole('button', { name: 'Change author' }).click()

    await dialog.getByText('The authorId field must be defined').waitFor()
    await dialog.waitFor()

    await mkdir('/opt/cursor/artifacts', { recursive: true })
    await page.screenshot({
      path: '/opt/cursor/artifacts/modal-form-validation.png',
      fullPage: true,
    })
  })

  test('changeAuthor from the index refreshes the row in place', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await createAdmin()
    const jordan = await User.create({
      fullName: 'Jordan Vaz',
      email: 'jordan@example.com',
      password: 'x',
    })
    const sam = await User.create({
      fullName: 'Sam Rivera',
      email: 'sam@example.com',
      password: 'x',
    })
    const post = await createPost('Action target', jordan.id)

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    const row = page.getByRole('row', { name: /Action target/ })

    let formGets = 0
    let documents = 0
    page.on('request', (request) => {
      if (request.resourceType() === 'document') documents += 1
      if (request.method() === 'GET' && request.url().includes('/actions/changeAuthor/form')) {
        formGets += 1
      }
    })

    await row.getByRole('button', { name: 'Change author' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('combobox').filter({ hasText: 'Jordan Vaz' }).waitFor()
    assert.equal(formGets, 1)

    await mkdir('/opt/cursor/artifacts', { recursive: true })
    await page.screenshot({
      path: '/opt/cursor/artifacts/modal-form-prefilled.png',
      fullPage: true,
    })

    await dialog.locator('#authorId').click()
    const picker = page.locator('[data-slot="popover-content"]')
    await picker.locator('[cmdk-input]').fill('sa')
    await picker.getByRole('option', { name: 'Sam Rivera' }).click()

    const url = page.url()
    await dialog.getByRole('button', { name: 'Change author' }).click()
    await page.getByText('Author updated').waitFor()
    await dialog.waitFor({ state: 'hidden' })
    await page.getByRole('cell', { name: 'Action target' }).waitFor()
    assert.equal(page.url(), url)
    assert.equal(documents, 0)

    await page.screenshot({
      path: '/opt/cursor/artifacts/modal-form-refreshed-table.png',
      fullPage: true,
    })

    await post.refresh()
    assert.equal(post.authorId, sam.id)

    await row.getByRole('button', { name: 'Change author' }).click()
    await dialog.getByRole('combobox').filter({ hasText: 'Sam Rivera' }).waitFor()
    assert.equal(formGets, 2)
  })

  test("record A's form never appears in record B's modal", async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await createAdmin()
    const jordan = await User.create({
      fullName: 'Jordan Vaz',
      email: 'jordan@example.com',
      password: 'x',
    })
    const sam = await User.create({
      fullName: 'Sam Rivera',
      email: 'sam@example.com',
      password: 'x',
    })
    const postA = await createPost('Row A', jordan.id)
    const postB = await createPost('Row B', sam.id)

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')

    const release = new Map<string, () => void>()
    const arrived = new Map<string, () => void>()
    await page.route(/\/actions\/changeAuthor\/form/, async (route) => {
      const recordId = new URL(route.request().url()).searchParams.get('recordId') ?? ''
      await new Promise<void>((resolve) => {
        release.set(recordId, resolve)
        arrived.get(recordId)?.()
      })
      try {
        await route.continue()
      } catch {
        // Closing the modal aborts the request. The body must not land anywhere.
      }
    })

    function hold(recordId: number) {
      const id = String(recordId)
      return new Promise<void>((resolve) => {
        if (release.has(id)) resolve()
        else arrived.set(id, resolve)
      })
    }

    const rowA = page.getByRole('row', { name: /Row A/ })
    const heldA = hold(postA.id)
    await rowA.getByRole('button', { name: 'Change author' }).click()
    await heldA
    await page.getByRole('dialog').getByText('Loading form').waitFor()
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })

    const rowB = page.getByRole('row', { name: /Row B/ })
    const heldB = hold(postB.id)
    await rowB.getByRole('button', { name: 'Change author' }).click()
    await heldB

    release.get(String(postB.id))?.()
    const dialog = page.getByRole('dialog')
    const author = dialog.getByRole('combobox')
    await author.filter({ hasText: 'Sam Rivera' }).waitFor()

    release.get(String(postA.id))?.()
    await author.filter({ hasText: 'Sam Rivera' }).waitFor()
    assert.equal(await author.filter({ hasText: 'Jordan Vaz' }).count(), 0)
  })
})
