import { test } from '@japa/runner'
import { allowConsole } from '#tests/helpers/console_guard'
import vine from '@vinejs/vine'
import testUtils from '@adonisjs/core/services/test_utils'
import { action, column, defineResource, field, type DataSource } from '@tzelonpulse/dashkit'
import dashkit from '@tzelonpulse/dashkit/services/main'
import Post from '#models/post'
import User from '#models/user'

interface Note {
  id: number
  title: string
}

const notes: Note[] = []
const updateDenied = new Set<number>()

const noteSource: DataSource<Note> = {
  async list(params) {
    const start = (params.page - 1) * params.perPage
    return {
      rows: notes.slice(start, start + params.perPage),
      total: notes.length,
      page: params.page,
      perPage: params.perPage,
    }
  },
  async find(id) {
    return notes.find((note) => note.id === Number(id)) ?? null
  },
  async create() {
    throw new Error('unused')
  },
  async update() {
    throw new Error('unused')
  },
  async delete(id) {
    const index = notes.findIndex((note) => note.id === Number(id))
    if (index >= 0) notes.splice(index, 1)
  },
}

test.group('Dashkit authorization (browser)', (group) => {
  group.setup(async () => {
    await testUtils.db().migrate()
    dashkit.register([
      defineResource({
        name: 'locked-notes',
        nav: { hidden: true },
        authorize: ({ ability, record }) => {
          if (ability === 'update' && record && updateDenied.has((record as Note).id)) return false
          return true
        },
        source: noteSource,
        transformer: (note) => ({ title: note.title }),
        validator: vine.object({ title: vine.string() }),
        form: () => [field.text('title')],
        table: () => [column('title')],
        actions: () => [
          action<Note>('delete')
            .label('Delete')
            .confirm({ heading: 'Delete note?', submit: 'Delete' })
            .run(async ({ record, source }) => {
              await source.delete(record!.id)
              return { refresh: true }
            }),
        ],
      }),
    ])
  })
  group.each.setup(() => testUtils.db().truncate())

  test('unauthorized buttons are hidden; authorized ones remain', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const published = await Post.create({
      title: 'Published piece',
      body: null,
      status: 'published',
      publishedAt: null,
    })
    const draft = await Post.create({
      title: 'Draft piece',
      body: null,
      status: 'draft',
      publishedAt: null,
    })

    await browserContext.loginAs(admin)

    // published post: policy denies delete with a reason → the button stays, disabled
    const page = await visit(`/admin/posts/${published.id}/edit`)
    await page.getByRole('button', { name: 'Change author' }).waitFor()
    const denied = page.getByRole('button', { name: 'Delete', exact: true })
    await denied.waitFor()
    assert.equal(await denied.getAttribute('aria-disabled'), 'true')

    // draft post: delete allowed → button present
    await page.goto(`http://localhost:${new URL(page.url()).port}/admin/posts/${draft.id}/edit`)
    await page.getByRole('button', { name: 'Delete', exact: true }).waitFor()

    // products: create denied → no New button on the index
    await page.goto(`http://localhost:${new URL(page.url()).port}/admin/products`)
    await page.getByRole('cell', { name: 'Keyboard' }).waitFor()
    assert.equal(await page.getByRole('link', { name: 'New' }).count(), 0)
  })

  test('a published row disables Delete; a draft row deletes', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    const published = await Post.create({
      title: 'Published piece',
      body: null,
      status: 'published',
      publishedAt: null,
    })
    const draft = await Post.create({
      title: 'Draft piece',
      body: null,
      status: 'draft',
      publishedAt: null,
    })

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    await page.getByRole('cell', { name: 'Published piece' }).waitFor()

    const publishedRow = page.getByRole('row', { name: /Published piece/ })
    const draftRow = page.getByRole('row', { name: /Draft piece/ })
    const denied = publishedRow.getByRole('button', { name: 'Delete', exact: true })
    await denied.waitFor()
    assert.equal(await denied.getAttribute('aria-disabled'), 'true')
    await publishedRow.getByRole('link', { name: 'Edit', exact: true }).waitFor()
    await draftRow.getByRole('button', { name: 'Delete', exact: true }).waitFor()

    await draftRow.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()
    await page.waitForURL(/\/admin\/posts$/)
    await page.getByText('Post deleted').waitFor()
    await page.getByRole('cell', { name: 'Draft piece' }).waitFor({ state: 'detached' })
    assert.isNull(await Post.find(draft.id))
    assert.isNotNull(await Post.find(published.id))
  })

  test('Edit is hidden on a row whose update ability is denied', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    notes.splice(0, notes.length)
    updateDenied.clear()
    notes.push({ id: 1, title: 'Editable note' }, { id: 2, title: 'Locked note' })
    updateDenied.add(2)

    await browserContext.loginAs(admin)
    const page = await visit('/admin/locked-notes')
    await page.getByRole('cell', { name: 'Locked note' }).waitFor()

    const locked = page.getByRole('row', { name: /Locked note/ })
    const editable = page.getByRole('row', { name: /Editable note/ })
    assert.equal(await locked.getByRole('link', { name: 'Edit', exact: true }).count(), 0)
    await locked.getByRole('link', { name: 'View', exact: true }).waitFor()
    await editable.getByRole('link', { name: 'Edit', exact: true }).waitFor()
  })

  test('a stale Delete toasts the policy message and refetches the row', async ({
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
      title: 'Flip me',
      body: null,
      status: 'draft',
      publishedAt: null,
    })

    await browserContext.loginAs(admin)
    // The browser logs the forbidden action response. The test asserts the toast.
    allowConsole(/status of 403/)
    const page = await visit('/admin/posts')
    const row = page.getByRole('row', { name: /Flip me/ })
    await row.getByRole('button', { name: 'Delete', exact: true }).waitFor()

    // The row was rendered as a draft. Publishing it flips PostPolicy.delete
    // before the click, so the action the table offered is now forbidden.
    post.status = 'published'
    await post.save()

    await row.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()

    await page.getByText('Only drafts can be deleted').waitFor()
    const denied = row.getByRole('button', { name: 'Delete', exact: true })
    await denied.waitFor()
    assert.equal(await denied.getAttribute('aria-disabled'), 'true')
    await page.getByRole('cell', { name: 'Flip me' }).waitFor()
    assert.equal(post.status, 'published')
    await post.refresh()
    assert.equal(post.status, 'published')
  })

  test('keyboard focus shows the policy message on a disabled Delete', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
    await Post.create({
      title: 'Published piece',
      body: null,
      status: 'published',
      publishedAt: null,
    })

    await browserContext.loginAs(admin)
    const page = await visit('/admin/posts')
    const row = page.getByRole('row', { name: /Published piece/ })
    const button = row.getByRole('button', { name: 'Delete', exact: true })
    await button.waitFor()
    await row.getByRole('link', { name: 'Edit', exact: true }).focus()
    await page.keyboard.press('Tab')

    const focused = row.locator(':focus')
    await focused.waitFor()
    assert.equal(await focused.getAttribute('aria-disabled'), 'true')
    assert.equal((await focused.innerText()).trim(), 'Delete')
    assert.equal(await button.getAttribute('aria-disabled'), 'true')
    const tooltip = page.getByRole('tooltip', { name: 'Only drafts can be deleted' })
    await tooltip.waitFor()
    const describedBy = await button.getAttribute('aria-describedby')
    assert.isNotNull(describedBy)
    assert.equal(await tooltip.getAttribute('id'), describedBy)
  })
})
