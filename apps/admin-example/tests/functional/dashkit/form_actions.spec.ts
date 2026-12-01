import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import testUtils from '@adonisjs/core/services/test_utils'
import { ApiSource, action, column, defineResource, field, type DataSource } from '@tzelonpulse/dashkit'
import dashkit from '@tzelonpulse/dashkit/services/main'
import Comment from '#models/comment'
import Post from '#models/post'
import User from '#models/user'

interface Note {
  id: number
  title: string
  locked: boolean
}

const notes: Note[] = []

const noteSource: DataSource<Note> = {
  async list(params) {
    return { rows: notes, total: notes.length, page: params.page, perPage: params.perPage }
  },
  async find(id) {
    return notes.find((note) => note.id === Number(id)) ?? null
  },
  async create() {
    throw new Error('unused')
  },
  async update(id, input) {
    const note = notes.find((row) => row.id === Number(id))
    if (!note) throw new Error('missing note')
    note.title = String(input.title ?? note.title)
    return note
  },
  async delete() {},
}

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

async function createPost(authorId: number | null = null) {
  return Post.create({
    title: 'Actionable',
    body: null,
    status: 'draft',
    publishedAt: null,
    visibility: 'public',
    authorId,
  })
}

test.group('Dashkit modal-form row actions', (group) => {
  group.setup(async () => {
    await testUtils.db().migrate()
    const url = process.env.API_EXAMPLE_URL
    if (!url) throw new Error('API_EXAMPLE_URL is not set')

    dashkit.register([
      defineResource({
        name: 'annotated-notes',
        nav: { hidden: true },
        authorize: ({ ability, record }) => {
          if (ability === 'retitle' && (record as Note | undefined)?.locked) {
            return { allowed: false, message: 'Locked notes cannot be retitled' }
          }
          return true
        },
        source: noteSource,
        transformer: (note) => ({ title: note.title }),
        validator: vine.object({ title: vine.string() }),
        form: () => [field.text('title')],
        table: () => [column('title')],
        actions: () => [
          action<Note>('retitle')
            .label('Retitle')
            .authorizationTooltip()
            .form([field.text('title').label('Title')])
            .fill(({ record }) => ({ title: record.title }))
            .validate(vine.object({ title: vine.string().trim().minLength(2) }))
            .run(async ({ record, data, source }) => {
              if (!record) return
              await source.update(record.id, { title: data.title })
              return { refresh: true }
            }),
        ],
      }),
      defineResource({
        name: 'catalog-items',
        nav: { hidden: true },
        source: new ApiSource(url),
        transformer: (product) => ({ name: product.name }),
        validator: vine.object({ name: vine.string() }),
        form: () => [field.text('name')],
        table: () => [column('name')],
        actions: () => [
          action<Record<string, unknown>>('rename')
            .label('Rename')
            .form([field.text('name').label('Name')])
            .fill(({ record }) => ({ name: record['name'] }))
            .validate(vine.object({ name: vine.string().trim().minLength(1) }))
            .run(async ({ record, data, source, notify }) => {
              const id = record?.['id']
              if (typeof id !== 'string' && typeof id !== 'number') return
              await source.update(id, { name: data.name })
              notify.success('Renamed')
              return { refresh: true }
            }),
        ],
      }),
    ])
  })

  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('the index ships changeAuthor as a lazy form and the row lists it', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await createPost()

    const response = await client.get('/admin/posts').withInertia().loginAs(admin)
    const table = response.inertiaProps.table as any
    const changeAuthor = table.meta.actions.find((spec: { name: string }) => spec.name === 'changeAuthor')

    assert.deepEqual(changeAuthor, {
      name: 'changeAuthor',
      label: 'Change author',
      color: 'default',
      url: '/admin/posts/actions/changeAuthor',
      form: 'lazy',
      formUrl: '/admin/posts/actions/changeAuthor/form',
    })
    assert.include(
      table.rows.find((row: { id: number }) => row.id === post.id).actions,
      'changeAuthor'
    )
  })

  test('the form endpoint returns the same nodes as the record page', async ({ client, assert }) => {
    const admin = await createAdmin()
    const author = await User.create({
      fullName: 'Jordan Vaz',
      email: 'jordan-form@example.com',
      password: 'x',
    })
    const post = await createPost(author.id)

    const edit = await client.get(`/admin/posts/${post.id}/edit`).withInertia().loginAs(admin)
    const pageForm = (edit.inertiaProps.schema as any).meta.actions.find(
      (spec: { name: string }) => spec.name === 'changeAuthor'
    ).form

    const response = await client
      .get('/admin/posts/actions/changeAuthor/form')
      .qs({ recordId: post.id })
      .loginAs(admin)

    response.assertStatus(200)
    assert.deepEqual(response.body().form, pageForm)
    assert.equal(response.body().form[0].value, author.id)
    assert.equal(response.body().form[0].valueLabel, 'Jordan Vaz')
  })

  test('an unknown action form is 404', async ({ client }) => {
    const admin = await createAdmin()
    const post = await createPost()

    const response = await client
      .get('/admin/posts/actions/nonsense/form')
      .qs({ recordId: post.id })
      .loginAs(admin)

    response.assertStatus(404)
    response.assertBodyContains({
      message: 'Unknown action "nonsense" on resource "posts"',
    })
  })

  test('an action without a form is 400', async ({ client }) => {
    const admin = await createAdmin()
    const post = await createPost()

    const response = await client
      .get('/admin/posts/actions/delete/form')
      .qs({ recordId: post.id })
      .loginAs(admin)

    response.assertStatus(400)
    response.assertBodyContains({
      message: 'Action "delete" on resource "posts" has no form',
    })
  })

  test('a bulk action form is 400', async ({ client }) => {
    const admin = await createAdmin()
    const post = await createPost()

    const response = await client
      .get('/admin/posts/actions/bulkDelete/form')
      .qs({ recordId: post.id })
      .loginAs(admin)

    response.assertStatus(400)
    response.assertBodyContains({
      message: 'Action "bulkDelete" on resource "posts" has no form',
    })
  })

  test('an unknown record form is 404', async ({ client }) => {
    const admin = await createAdmin()

    const response = await client
      .get('/admin/posts/actions/changeAuthor/form')
      .qs({ recordId: 999999 })
      .loginAs(admin)

    response.assertStatus(404)
    response.assertBodyContains({
      message: 'Resource "posts" with id "999999" not found',
    })
  })

  test('a form without recordId is 400', async ({ client }) => {
    const admin = await createAdmin()

    const response = await client.get('/admin/posts/actions/changeAuthor/form').loginAs(admin)

    response.assertStatus(400)
    response.assertBodyContains({ message: 'Form action requires recordId' })
  })

  test('a denied record form is 403', async ({ client }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const posts = dashkit.get('posts')
    const previous = posts.authorize
    posts.authorize = async (ctx) => {
      if (ctx.ability === 'changeAuthor') return { allowed: false, message: 'Authors are locked' }
      return previous ? previous(ctx) : true
    }

    try {
      const response = await client
        .get('/admin/posts/actions/changeAuthor/form')
        .qs({ recordId: post.id })
        .loginAs(admin)

      response.assertStatus(403)
      response.assertBodyContains({ message: 'Authors are locked' })
    } finally {
      posts.authorize = previous
    }
  })

  test('a disabled form action is 403 with the policy message', async ({ client, assert }) => {
    const admin = await createAdmin()
    notes.splice(0, notes.length, { id: 2, title: 'Locked', locked: true })

    const response = await client
      .get('/admin/annotated-notes/actions/retitle/form')
      .qs({ recordId: 2 })
      .loginAs(admin)

    response.assertStatus(403)
    response.assertBodyContains({ message: 'Locked notes cannot be retitled' })
    assert.equal(notes[0].title, 'Locked')
  })

  test('a denied changeAuthor submit is 403 before validation', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const posts = dashkit.get('posts')
    const previous = posts.authorize
    posts.authorize = async (ctx) => {
      if (ctx.ability === 'changeAuthor') return { allowed: false, message: 'Authors are locked' }
      return previous ? previous(ctx) : true
    }

    try {
      const response = await client
        .post('/admin/posts/actions/changeAuthor')
        .withInertia()
        .header('Referer', '/admin/posts')
        .header('X-Inertia-Error-Bag', 'action.changeAuthor')
        .withCsrfToken()
        .loginAs(admin)
        .json({ recordId: post.id, authorId: 'not-a-number', context: 'table' })
        .accept('text/html')

      response.assertStatus(200)
      assert.equal(
        (response.inertiaProps as { flash?: { error?: string } }).flash?.error,
        'Authors are locked'
      )
      assert.notProperty(
        (response.inertiaProps as { errors?: object }).errors ?? {},
        'action.changeAuthor'
      )
      await post.refresh()
      assert.isNull(post.authorId)
    } finally {
      posts.authorize = previous
    }
  })

  test('an unknown record is 404 before validation', async ({ client, assert }) => {
    const admin = await createAdmin()

    const response = await client
      .post('/admin/posts/actions/changeAuthor')
      .withInertia()
      .header('Referer', '/admin/posts')
      .header('X-Inertia-Error-Bag', 'action.changeAuthor')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: 999999, authorId: 'not-a-number', context: 'table' })
      .accept('text/html')

    response.assertStatus(200)
    assert.include(
      (response.inertiaProps as { flash?: { error?: string } }).flash?.error ?? '',
      'not found'
    )
    assert.notProperty(
      (response.inertiaProps as { errors?: object }).errors ?? {},
      'action.changeAuthor'
    )
  })

  test('a form action fills and updates a record through ApiSource', async ({ client, assert }) => {
    const admin = await createAdmin()
    const url = process.env.API_EXAMPLE_URL
    if (!url) throw new Error('API_EXAMPLE_URL is not set')

    const before = (await (await fetch(`${url}/1`)).json()) as { name: string }
    assert.equal(before.name, 'Keyboard')

    try {
      const form = await client
        .get('/admin/catalog-items/actions/rename/form')
        .qs({ recordId: 1 })
        .loginAs(admin)

      form.assertStatus(200)
      assert.equal(form.body().form[0].key, 'name')
      assert.equal(form.body().form[0].value, 'Keyboard')

      const renamed = await client
        .post('/admin/catalog-items/actions/rename')
        .withInertia()
        .header('Referer', '/admin/catalog-items')
        .withCsrfToken()
        .loginAs(admin)
        .json({ recordId: 1, name: 'Mechanical keyboard', context: 'table' })

      renamed.assertStatus(200)
      assert.equal(
        (renamed.inertiaProps as { flash?: { success?: string } }).flash?.success,
        'Renamed'
      )

      const after = (await (await fetch(`${url}/1`)).json()) as { name: string }
      assert.equal(after.name, 'Mechanical keyboard')
    } finally {
      await fetch(`${url}/1`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Keyboard' }),
      })
    }
  })

  test('an embedded child action and its form use the unscoped child route', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const owner = await Post.create({
      title: 'Owner',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })
    const other = await Post.create({
      title: 'Other',
      body: null,
      status: 'draft',
      publishedAt: null,
      visibility: 'public',
    })
    const mine = await Comment.create({
      authorName: 'Ada',
      body: 'Mine',
      status: 'pending',
      postId: owner.id,
    })
    const foreign = await Comment.create({
      authorName: 'Bea',
      body: 'Theirs',
      status: 'pending',
      postId: other.id,
    })

    const comments = dashkit.get('comments')
    const previous = comments.actions
    comments.actions = () => [
      ...(previous?.() ?? []),
      action<Comment>('rename')
        .label('Rename')
        .form([field.text('authorName').label('Author name')])
        .fill(({ record }) => ({ authorName: record.authorName }))
        .validate(vine.object({ authorName: vine.string().trim().minLength(1) }))
        .run(async ({ record, data, source, notify }) => {
          if (!record) return
          await source.update(record.id, { authorName: data.authorName })
          notify.success('Comment renamed')
          return { refresh: true }
        }),
    ]

    try {
      const edit = await client.get(`/admin/posts/${owner.id}/edit`).withInertia().loginAs(admin)
      const table = (edit.inertiaProps.relations as any).table
      const rename = table.meta.actions.find((spec: { name: string }) => spec.name === 'rename')

      assert.equal(rename.form, 'lazy')
      assert.equal(rename.url, '/admin/comments/actions/rename')
      assert.equal(rename.formUrl, '/admin/comments/actions/rename/form')
      assert.include(
        table.rows.map((row: { id: number }) => row.id),
        mine.id
      )
      assert.notInclude(
        table.rows.map((row: { id: number }) => row.id),
        foreign.id
      )

      const form = await client
        .get('/admin/comments/actions/rename/form')
        .qs({ recordId: foreign.id })
        .loginAs(admin)
      form.assertStatus(200)
      assert.equal(form.body().form[0].value, 'Bea')

      const approved = await client
        .post('/admin/comments/actions/approve')
        .withInertia()
        .header('Referer', `/admin/posts/${owner.id}/edit`)
        .withCsrfToken()
        .loginAs(admin)
        .json({ recordId: foreign.id, context: 'table' })
      approved.assertStatus(200)
      assert.equal(
        (approved.inertiaProps as { flash?: { success?: string } }).flash?.success,
        'Comment approved'
      )
      await foreign.refresh()
      assert.equal(foreign.status, 'approved')

      const renamed = await client
        .post('/admin/comments/actions/rename')
        .withInertia()
        .header('Referer', `/admin/posts/${owner.id}/edit`)
        .withCsrfToken()
        .loginAs(admin)
        .json({ recordId: foreign.id, authorName: 'Bea Renamed', context: 'table' })
      renamed.assertStatus(200)
      assert.equal(
        (renamed.inertiaProps as { flash?: { success?: string } }).flash?.success,
        'Comment renamed'
      )
      await foreign.refresh()
      assert.equal(foreign.authorName, 'Bea Renamed')
      assert.equal(foreign.postId, other.id)
    } finally {
      comments.actions = previous
    }
  })
})
