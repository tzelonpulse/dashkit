import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import testUtils from '@adonisjs/core/services/test_utils'
import { AuthorizationResponse, BasePolicy } from '@adonisjs/bouncer'
import { ApiSource, action, column, defineResource, field, bouncerPolicy, type DataSource } from '@tzelonpulse/dashkit'
import { assertActionAvailable, assertActionDisabled, assertActionFlash, assertActionRedirect } from '@tzelonpulse/dashkit/testing'
import dashkit from '@tzelonpulse/dashkit/services/main'
import Post from '#models/post'
import User from '#models/user'

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

async function createPost(status: 'draft' | 'published') {
  return Post.create({ title: `A ${status} post`, body: null, status, publishedAt: null })
}

test.group('Dashkit authorization', (group) => {
  group.setup(async () => {
    await testUtils.db().migrate()

    // a resource whose viewAny is denied — must vanish from nav and 403 on index
    dashkit.register([
      defineResource({
        name: 'forbidden-things',
        authorize: ({ ability }) => ability !== 'viewAny',
        source: {} as DataSource,
        transformer: (record) => record as Record<string, unknown>,
        validator: vine.object({}),
        form: () => [],
        table: () => [],
      }),
    ])
  })

  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('server enforcement: deleting a published post is 403, draft is allowed', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const published = await createPost('published')

    const denied = await client
      .post('/admin/posts/actions/delete')
      .withInertia()
      .header('Referer', '/admin/posts?page=2')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: published.id, context: 'table' })

    denied.assertStatus(200)
    assertActionFlash(denied, { error: 'Only drafts can be deleted' })
    assertActionRedirect(denied, { back: true })
    assert.isNotNull(await Post.find(published.id))

    const draft = await createPost('draft')
    const allowed = await client
      .post('/admin/posts/actions/delete')
      .withInertia()
      .header('Referer', `/admin/posts/${draft.id}/edit`)
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: draft.id, context: 'record' })

    allowed.assertStatus(200)
    assertActionFlash(allowed, { success: 'Post deleted' })
    assertActionRedirect(allowed, '/admin/posts')
    assert.isNull(await Post.find(draft.id))
  })

  test('published post edit shows delete disabled with the policy message', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const published = await createPost('published')

    const response = await client
      .get(`/admin/posts/${published.id}/edit`)
      .withInertia()
      .loginAs(admin)

    const schema = response.inertiaProps.schema as any
    assert.deepEqual(schema.meta.abilities, { update: true, delete: false })
    assert.deepEqual(
      schema.meta.actions.map((spec: any) => spec.name),
      ['delete', 'changeAuthor']
    )
    assert.deepEqual(schema.meta.disabledActions, { delete: 'Only drafts can be deleted' })

    const draft = await createPost('draft')
    const draftResponse = await client
      .get(`/admin/posts/${draft.id}/edit`)
      .withInertia()
      .loginAs(admin)
    assert.deepEqual(
      (draftResponse.inertiaProps.schema as any).meta.actions.map((spec: any) => spec.name),
      ['delete', 'changeAuthor']
    )
    assert.notProperty(draftResponse.inertiaProps.schema.meta, 'disabledActions')
  })

  test('products: create denied — hidden from table meta, 403 on the routes', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const index = await client.get('/admin/products').withInertia().loginAs(admin)
    assert.isFalse((index.inertiaProps.table as any).meta.abilities.create)

    const createPage = await client.get('/admin/products/create').withInertia().loginAs(admin)
    createPage.assertStatus(403)

    const store = await client
      .post('/admin/products')
      .withCsrfToken()
      .loginAs(admin)
      .json({ name: 'Nope', category: 'toys' })
    store.assertStatus(403)
  })

  test('ApiSource products index rows carry abilities and actions', async ({ client, assert }) => {
    const admin = await createAdmin()

    const index = await client.get('/admin/products').withInertia().loginAs(admin)
    index.assertStatus(200)
    const rows = (index.inertiaProps.table as { rows: Array<Record<string, any>> }).rows
    const keyboard = rows.find((row) => row.values.name === 'Keyboard')
    assert.exists(keyboard)
    // create is denied on the resource; view/update/delete are not, and products
    // declare no row actions. Same TableRow shape as a Lucid index.
    for (const row of rows) {
      assert.deepEqual(row.abilities, { view: true, update: true, delete: true })
      assert.deepEqual(row.actions, [])
      assert.notProperty(row.values, 'abilities')
      assert.notProperty(row.values, 'actions')
    }
  })

  test('viewAny: denied resource is 403 on index and absent from the nav', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const index = await client.get('/admin/forbidden-things').withInertia().loginAs(admin)
    index.assertStatus(403)

    const posts = await client.get('/admin/posts').withInertia().loginAs(admin)
    const labels = ((posts.inertiaProps as any).nav.items as Array<{ label: string }>).map(
      (item) => item.label
    )
    assert.notInclude(labels, 'Forbidden things')
  })

  test('index rows: draft may delete, published may not', async ({ client, assert }) => {
    const admin = await createAdmin()
    const draft = await createPost('draft')
    const published = await createPost('published')

    const response = await client.get('/admin/posts').withInertia().loginAs(admin)
    response.assertStatus(200)
    const table = response.inertiaProps.table
    assertActionAvailable(table, 'delete', draft.id)
    assertActionDisabled(table, 'delete', published.id, 'Only drafts can be deleted')
    const rows = (table as { rows: Array<Record<string, any>> }).rows
    const draftRow = rows.find((row) => row.id === draft.id)!
    const publishedRow = rows.find((row) => row.id === published.id)!

    assert.isTrue(draftRow.abilities.view)
    assert.isTrue(draftRow.abilities.update)
    assert.isTrue(draftRow.abilities.delete)
    assert.isFalse(publishedRow.abilities.delete)
    assert.notProperty(draftRow, 'disabledActions')
    assert.notProperty(draftRow.values, 'abilities')
    assert.notProperty(publishedRow.values, 'actions')
    assert.notProperty(publishedRow.values, 'disabledActions')
  })

  test('visible() hides an action the policy allows, and the endpoint 403s', async ({
    client,
    assert,
  }) => {
    interface Note {
      id: number
      title: string
      status: 'draft' | 'published'
    }
    const notes: Note[] = [
      { id: 1, title: 'Draft note', status: 'draft' },
      { id: 2, title: 'Published note', status: 'published' },
    ]

    dashkit.register([
      defineResource({
        name: 'visibility-notes',
        nav: { hidden: true },
        // "archive" is denied for published notes. "publish" and "update" are
        // allowed, so a published note can still open its edit page — only
        // .visible() should hide Publish, and .ability('archive') should hide
        // Shelve (filtering on the action name would let Shelve through).
        authorize: ({ ability, record }) => {
          if (ability === 'archive') return !record || (record as Note).status !== 'published'
          return true
        },
        source: {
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
          async delete() {},
        },
        transformer: (note) => ({ title: note.title, status: note.status }),
        validator: vine.object({ title: vine.string() }),
        form: () => [field.text('title')],
        table: () => [column('title'), column('status')],
        actions: () => [
          action<Note>('publish')
            .label('Publish')
            .visible((note) => note.status === 'draft')
            .confirm({ heading: 'Publish?' })
            .run(async () => ({ refresh: true })),
          action<Note>('shelve')
            .label('Shelve')
            .ability('archive')
            .confirm({ heading: 'Shelve?' })
            .run(async () => ({ refresh: true })),
        ],
      }),
    ])

    const admin = await createAdmin()
    const index = await client.get('/admin/visibility-notes').withInertia().loginAs(admin)
    const rows = (index.inertiaProps.table as { rows: Array<Record<string, any>> }).rows
    const draftRow = rows.find((row) => row.id === 1)!
    const publishedRow = rows.find((row) => row.id === 2)!
    assert.includeMembers(draftRow.actions, ['publish', 'shelve'])
    assert.notInclude(publishedRow.actions, 'publish')
    assert.notInclude(publishedRow.actions, 'shelve')

    const draftForm = await client
      .get('/admin/visibility-notes/1/edit')
      .withInertia()
      .loginAs(admin)
    const publishedForm = await client
      .get('/admin/visibility-notes/2/edit')
      .withInertia()
      .loginAs(admin)
    assert.includeMembers(
      (draftForm.inertiaProps.schema as any).meta.actions.map(
        (spec: { name: string }) => spec.name
      ),
      ['publish', 'shelve']
    )
    assert.deepEqual(
      (publishedForm.inertiaProps.schema as any).meta.actions.map(
        (spec: { name: string }) => spec.name
      ),
      []
    )

    const denied = await client
      .post('/admin/visibility-notes/actions/publish')
      .withInertia()
      .header('Referer', '/admin/visibility-notes')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: 2, context: 'table' })
    denied.assertStatus(200)
    assert.equal(
      (denied.inertiaProps as { flash?: { error?: string } }).flash?.error,
      'Not authorized to publish on resource "visibility-notes"'
    )
    assert.equal(notes[1].status, 'published')

    const allowed = await client
      .post('/admin/visibility-notes/actions/publish')
      .withInertia()
      .header('Referer', '/admin/visibility-notes')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: 1, context: 'table' })
    allowed.assertStatus(200)
    assert.include(String(allowed.body().url), '/admin/visibility-notes')
  })

  test('DELETE of a published post returns the policy message', async ({ client, assert }) => {
    const admin = await createAdmin()
    const published = await createPost('published')

    const denied = await client
      .delete(`/admin/posts/${published.id}`)
      .withCsrfToken()
      .loginAs(admin)

    denied.assertStatus(403)
    denied.assertBodyContains({ message: 'Only drafts can be deleted' })
    assert.isNotNull(await Post.find(published.id))
  })

  test('a plain Bouncer false stays hidden and AuthorizationResponse.deny disables the action', async ({
    client,
    assert,
  }) => {
    class HoldPolicy extends BasePolicy {
      viewAny() {
        return true
      }
      view() {
        return true
      }
      create() {
        return true
      }
      update() {
        return true
      }
      delete() {
        return true
      }
      plain() {
        return false
      }
      reasoned() {
        return AuthorizationResponse.deny('Only drafts can be deleted')
      }
    }

    const notes = [{ id: 1, title: 'Held' }]
    dashkit.register([
      defineResource({
        name: 'hold-notes',
        nav: { hidden: true },
        authorize: bouncerPolicy(HoldPolicy),
        source: {
          async list(params) {
            return { rows: notes, total: notes.length, page: params.page, perPage: params.perPage }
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
          async delete() {},
        },
        transformer: (note) => ({ title: note.title }),
        validator: vine.object({}),
        form: () => [field.text('title')],
        table: () => [column('title')],
        actions: () => [
          action('plain').label('Plain').authorizationTooltip().confirm({ heading: 'Plain?' }).run(async () => ({})),
          action('reasoned')
            .label('Reasoned')
            .authorizationTooltip()
            .confirm({ heading: 'Reasoned?' })
            .run(async () => ({})),
        ],
      }),
    ])

    const admin = await createAdmin()
    const index = await client.get('/admin/hold-notes').withInertia().loginAs(admin)
    index.assertStatus(200)
    const row = (index.inertiaProps.table as { rows: Array<Record<string, any>> }).rows[0]
    assert.notInclude(row.actions, 'plain')
    assert.notInclude(row.actions, 'reasoned')
    assert.deepEqual(row.disabledActions, { reasoned: 'Only drafts can be deleted' })

    const plain = await client
      .post('/admin/hold-notes/actions/plain')
      .withInertia()
      .header('Referer', '/admin/hold-notes')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: 1, context: 'table' })
    plain.assertStatus(200)
    assert.equal(
      (plain.inertiaProps as { flash?: { error?: string } }).flash?.error,
      'Not authorized to plain on resource "hold-notes"'
    )

    const reasoned = await client
      .post('/admin/hold-notes/actions/reasoned')
      .withInertia()
      .header('Referer', '/admin/hold-notes')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: 1, context: 'table' })
    reasoned.assertStatus(200)
    assert.equal(
      (reasoned.inertiaProps as { flash?: { error?: string } }).flash?.error,
      'Only drafts can be deleted'
    )
  })

  test('an ApiSource row carries disabledActions for a denied tooltip action', async ({
    client,
    assert,
  }) => {
    const url = process.env.API_EXAMPLE_URL
    if (!url) throw new Error('API_EXAMPLE_URL is not set')

    dashkit.register([
      defineResource({
        name: 'catalog-holds',
        nav: { hidden: true },
        authorize: ({ ability, record }) => {
          if (ability === 'retire' && record && (record as { name?: string }).name === 'Keyboard') {
            return { allowed: false, message: 'Keyboards stay in the catalog' }
          }
          return true
        },
        source: new ApiSource(url),
        transformer: (product) => ({ name: product.name }),
        validator: vine.object({}),
        form: () => [field.text('name')],
        table: () => [column('name')],
        actions: () => [
          action('retire')
            .label('Retire')
            .authorizationTooltip()
            .confirm({ heading: 'Retire?' })
            .run(async () => ({ refresh: true })),
        ],
      }),
    ])

    const admin = await createAdmin()
    const index = await client.get('/admin/catalog-holds').withInertia().loginAs(admin)
    index.assertStatus(200)
    const rows = (index.inertiaProps.table as { rows: Array<Record<string, any>> }).rows
    const keyboard = rows.find((row) => row.values.name === 'Keyboard')
    const kettle = rows.find((row) => row.values.name === 'Kettle')
    assert.exists(keyboard)
    assert.exists(kettle)
    assert.notInclude(keyboard!.actions, 'retire')
    assert.deepEqual(keyboard!.disabledActions, { retire: 'Keyboards stay in the catalog' })
    assert.include(kettle!.actions, 'retire')
    assert.notProperty(kettle, 'disabledActions')
  })
})
