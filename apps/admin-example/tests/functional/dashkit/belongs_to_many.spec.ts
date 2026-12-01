import { execFile } from 'node:child_process'
import { readFile, rm } from 'node:fs/promises'
import { promisify } from 'node:util'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import { AuthorizationResponse, BasePolicy } from '@adonisjs/bouncer'
import vine from '@vinejs/vine'
import { bouncerPolicy, defineResource, field, LucidSource, relation } from '@tzelonpulse/dashkit'
import { assertActionFlash, assertActionRedirect } from '@tzelonpulse/dashkit/testing'
import dashkit from '@tzelonpulse/dashkit/services/main'
import Post from '#models/post'
import Tag from '#models/tag'
import User from '#models/user'

const exec = promisify(execFile)

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

async function createPost() {
  return Post.create({ title: 'Owner', body: null, status: 'draft', publishedAt: null })
}

async function pivotRow(postId: number, tagId: number) {
  return db.from('post_tags').where({ post_id: postId, tag_id: tagId }).first()
}

async function listen(run: () => Promise<void>): Promise<string[]> {
  const knex = db.connection().getReadClient()
  const sql: string[] = []
  const onQuery = (query: { sql: string }) => {
    sql.push(query.sql)
  }
  knex.on('query', onQuery)
  try {
    await run()
  } finally {
    knex.off('query', onQuery)
  }
  return sql
}

test.group('BelongsToMany attach and detach', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('an empty tags tab still renders', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const response = await client.get(`/admin/posts/${post.id}/edit`).withInertia().loginAs(admin)
    response.assertStatus(200)
    const relations = response.inertiaProps.relations as { tabs: Array<{ label: string; badge: number | null }> }
    assert.equal(relations.tabs.find((tab) => tab.label === 'Tags')?.badge ?? null, null)
  })

  test('edit shows attach and detach on the relation route; view keeps the table only', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const tag = await Tag.create({ name: 'News' })
    await post.related('relatedTags').attach({ [tag.id]: { order: 4 } })

    const edit = await client
      .get(`/admin/posts/${post.id}/edit`)
      .qs({ relation: 'relatedTags' })
      .withInertia()
      .loginAs(admin)
    edit.assertStatus(200)
    const relations = edit.inertiaProps.relations as any
    const tab = relations.tabs.find((item: { label: string }) => item.label === 'Tags')
    assert.equal(tab.name, 'relatedTags')
    assert.equal(tab.badge, 1)
    assert.deepEqual(
      relations.table.columns.map((column: { key: string }) => column.key),
      ['name', 'order']
    )
    assert.equal(relations.table.rows[0].values.name, 'News')
    assert.equal(Number(relations.table.rows[0].values.order), 4)
    assert.deepEqual(
      relations.table.meta.actions.map((spec: { name: string }) => spec.name),
      ['detach']
    )
    assert.deepEqual(
      relations.table.meta.bulkActions.map((spec: { name: string }) => spec.name),
      ['bulkDetach']
    )
    assert.deepEqual(
      relations.table.meta.headerActions.map((spec: { name: string }) => spec.name),
      ['attach']
    )
    assert.equal(
      relations.table.meta.headerActions[0].formUrl,
      `/admin/posts/${post.id}/relations/relatedTags/actions/attach/form`
    )
    assert.equal(
      relations.table.meta.actions[0].url,
      `/admin/posts/${post.id}/relations/relatedTags/actions/detach`
    )
    assert.equal(relations.table.meta.urls.index, '/admin/tags')
    assert.isFalse(relations.table.meta.abilities.create)

    const form = await client
      .get(`/admin/posts/${post.id}/relations/relatedTags/actions/attach/form`)
      .loginAs(admin)
    form.assertStatus(200)
    assert.equal(
      form.body().form[0].source.endpoint,
      `/admin/posts/${post.id}/relations/relatedTags/attach-options`
    )

    const view = await client
      .get(`/admin/posts/${post.id}`)
      .qs({ relation: 'relatedTags' })
      .withInertia()
      .loginAs(admin)
    const viewTable = (view.inertiaProps.relations as any).table
    assert.equal(viewTable.rows[0].values.name, 'News')
    assert.deepEqual(viewTable.meta.actions, [])
    assert.deepEqual(viewTable.meta.bulkActions, [])
    assert.isUndefined(viewTable.meta.headerActions)
  })

  test('attach saves the pivot value', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const tag = await Tag.create({ name: 'Launch' })

    const response = await client
      .post(`/admin/posts/${post.id}/relations/relatedTags/actions/attach`)
      .withInertia()
      .header('Referer', `/admin/posts/${post.id}/edit?relation=relatedTags`)
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordIds: [tag.id], order: 3, context: 'table' })

    response.assertStatus(200)
    assert.equal(
      (response.inertiaProps as { flash?: { success?: string } }).flash?.success,
      'Tag attached'
    )
    const saved = await pivotRow(post.id, tag.id)
    assert.equal(Number(saved?.order), 3)
  })

  test('attach-options uses a pivot whereNotIn and omits attached ids', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const attached = await Tag.create({ name: 'Kept' })
    const free = await Tag.create({ name: 'Free' })
    await post.related('relatedTags').attach([attached.id])

    let body: Array<{ value: number; label: string }> = []
    const sql = await listen(async () => {
      const response = await client
        .get(`/admin/posts/${post.id}/relations/relatedTags/attach-options`)
        .qs({ q: '' })
        .loginAs(admin)
      response.assertStatus(200)
      body = response.body()
    })

    assert.deepEqual(
      body.map((option) => option.label),
      ['Free']
    )
    assert.notInclude(
      body.map((option) => option.value),
      attached.id
    )
    assert.include(
      body.map((option) => option.value),
      free.id
    )
    assert.isTrue(sql.some((statement) => /not in/i.test(statement) && /post_tags/i.test(statement)))
  })

  test('an already attached id is skipped', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const kept = await Tag.create({ name: 'Kept' })
    const added = await Tag.create({ name: 'Added' })
    await post.related('relatedTags').attach({ [kept.id]: { order: 1 } })

    const response = await client
      .post(`/admin/posts/${post.id}/relations/relatedTags/actions/attach`)
      .withInertia()
      .header('Referer', `/admin/posts/${post.id}/edit`)
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordIds: [kept.id, added.id], order: 9, context: 'table' })

    response.assertStatus(200)
    assert.equal(
      (response.inertiaProps as { flash?: { success?: string } }).flash?.success,
      '1 tag attached, 1 skipped'
    )
    assert.equal(Number((await pivotRow(post.id, kept.id))?.order), 1)
    assert.equal(Number((await pivotRow(post.id, added.id))?.order), 9)
  })

  test('an unknown id is a 422 and writes nothing', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await createPost()

    const response = await client
      .post(`/admin/posts/${post.id}/relations/relatedTags/actions/attach`)
      .header('accept', 'application/json')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordIds: ['99999'], context: 'table' })

    response.assertStatus(422)
    assert.lengthOf(await db.from('post_tags').where('post_id', post.id), 0)
  })

  test('an id outside attachQuery is a 422', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const hidden = await Tag.create({ name: 'Hidden' })
    const visible = await Tag.create({ name: 'Public' })
    const posts = dashkit.get('posts')
    const original = posts.relations
    posts.relations = () =>
      (original?.() ?? []).map((def) =>
        def.name === 'relatedTags' ? def.attachQuery((query) => query.where('name', 'Public')) : def
      )

    try {
      const options = await client
        .get(`/admin/posts/${post.id}/relations/relatedTags/attach-options`)
        .loginAs(admin)
      assert.deepEqual(
        (options.body() as Array<{ label: string }>).map((option) => option.label),
        ['Public']
      )

      const rejected = await client
        .post(`/admin/posts/${post.id}/relations/relatedTags/actions/attach`)
        .header('accept', 'application/json')
        .withCsrfToken()
        .loginAs(admin)
        .json({ recordIds: [hidden.id], context: 'table' })
      rejected.assertStatus(422)
      assert.isNull(await pivotRow(post.id, hidden.id))

      const accepted = await client
        .post(`/admin/posts/${post.id}/relations/relatedTags/actions/attach`)
        .withInertia()
        .header('Referer', `/admin/posts/${post.id}/edit`)
        .withCsrfToken()
        .loginAs(admin)
        .json({ recordIds: [visible.id], context: 'table' })
      accepted.assertStatus(200)
      assert.isNotNull(await pivotRow(post.id, visible.id))
    } finally {
      posts.relations = original
    }
  })

  test('detach uses the relation route and leaves the tag row', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const tag = await Tag.create({ name: 'News' })
    await post.related('relatedTags').attach([tag.id])

    const wrong = await client
      .post('/admin/tags/actions/detach')
      .withInertia()
      .header('Referer', `/admin/posts/${post.id}/edit`)
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: tag.id, context: 'table' })
    wrong.assertStatus(404)
    assert.isNotNull(await pivotRow(post.id, tag.id))

    const response = await client
      .post(`/admin/posts/${post.id}/relations/relatedTags/actions/detach`)
      .withInertia()
      .header('Referer', `/admin/posts/${post.id}/edit?relation=relatedTags`)
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: tag.id, context: 'table' })

    response.assertStatus(200)
    assert.equal(
      (response.inertiaProps as { flash?: { success?: string } }).flash?.success,
      '1 tag detached'
    )
    assert.isNull(await pivotRow(post.id, tag.id))

    const index = await client.get('/admin/tags').withInertia().loginAs(admin)
    assert.include(
      ((index.inertiaProps as any).table.rows as Array<{ values: { name: string } }>).map(
        (row) => row.values.name
      ),
      'News'
    )
  })

  test('bulk detach skips a denied row and loads the rows with one whereIn', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const open = await Tag.create({ name: 'Open' })
    const locked = await Tag.create({ name: 'Locked' })
    await post.related('relatedTags').attach([open.id, locked.id])

    const posts = dashkit.get('posts')
    const previous = posts.authorize
    posts.authorize = async (ctx) => {
      if (ctx.ability === 'detach') {
        const tag = ctx.args?.[0] as { name?: string } | undefined
        if (tag?.name === 'Locked') return { allowed: false, message: 'Keep locked' }
        return true
      }
      return previous ? previous(ctx) : true
    }

    try {
      let flash = ''
      const sql = await listen(async () => {
        const response = await client
          .post(`/admin/posts/${post.id}/relations/relatedTags/actions/bulkDetach`)
          .withInertia()
          .header('Referer', `/admin/posts/${post.id}/edit`)
          .withCsrfToken()
          .loginAs(admin)
          .json({ recordIds: [open.id, locked.id], context: 'table' })
        response.assertStatus(200)
        flash = (response.inertiaProps as { flash?: { success?: string } }).flash?.success ?? ''
      })

      assert.equal(flash, '1 tag detached, 1 skipped')
      assert.isNull(await pivotRow(post.id, open.id))
      assert.isNotNull(await pivotRow(post.id, locked.id))
      assert.isNotNull(await Tag.find(open.id))
      assert.isNotNull(await Tag.find(locked.id))

      const selects = sql.filter((statement) => /from [`"]tags[`"]/i.test(statement))
      assert.lengthOf(selects, 1)
      assert.match(selects[0], /in \(/i)
      assert.notMatch(selects[0], /[`"]id[`"]\s*=\s*(\?|\$\d+)/i)
    } finally {
      posts.authorize = previous
    }
  })

  test('a denied attach writes nothing and shows the policy message', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const tag = await Tag.create({ name: 'News' })
    const posts = dashkit.get('posts')
    const previous = posts.authorize
    posts.authorize = ({ ability }) => {
      if (ability === 'attach') return { allowed: false, message: 'No attaching' }
      return true
    }

    try {
      const response = await client
        .post(`/admin/posts/${post.id}/relations/relatedTags/actions/attach`)
        .withInertia()
        .header('Referer', `/admin/posts/${post.id}/edit`)
        .withCsrfToken()
        .loginAs(admin)
        .json({ recordIds: [tag.id], context: 'table' })
      response.assertStatus(200)
      assert.equal(
        (response.inertiaProps as { flash?: { error?: string } }).flash?.error,
        'No attaching'
      )
      assert.isNull(await pivotRow(post.id, tag.id))
    } finally {
      posts.authorize = previous
    }
  })

  test('a denied detach writes nothing and shows the policy message', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const tag = await Tag.create({ name: 'News' })
    await post.related('relatedTags').attach({ [tag.id]: { order: 2 } })
    const posts = dashkit.get('posts')
    const previous = posts.authorize
    posts.authorize = ({ ability }) => {
      if (ability === 'detach') return { allowed: false, message: 'No detaching' }
      return true
    }

    try {
      const response = await client
        .post(`/admin/posts/${post.id}/relations/relatedTags/actions/detach`)
        .withInertia()
        .header('Referer', `/admin/posts/${post.id}/edit`)
        .withCsrfToken()
        .loginAs(admin)
        .json({ recordId: tag.id, context: 'table' })
      response.assertStatus(200)
      assert.equal(
        (response.inertiaProps as { flash?: { error?: string } }).flash?.error,
        'No detaching'
      )
      assert.equal(Number((await pivotRow(post.id, tag.id))?.order), 2)
    } finally {
      posts.authorize = previous
    }
  })

  test('bulk detach of records that are not attached flashes that nothing was attached', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const loose = await Tag.create({ name: 'Loose' })

    const response = await client
      .post(`/admin/posts/${post.id}/relations/relatedTags/actions/bulkDetach`)
      .withInertia()
      .header('Referer', `/admin/posts/${post.id}/edit`)
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordIds: [loose.id], context: 'table' })

    response.assertStatus(200)
    assert.equal(
      (response.inertiaProps as { flash?: { error?: string } }).flash?.error,
      'None of the selected records are attached'
    )
    assert.isNull(await pivotRow(post.id, loose.id))
    assert.isNotNull(await Tag.find(loose.id))
  })

  test('a lazy policy that denies detach flashes the denial and writes nothing', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const tag = await Tag.create({ name: 'News' })
    await post.related('relatedTags').attach({ [tag.id]: { order: 2 } })
    const posts = dashkit.get('posts')
    const previous = posts.authorize
    posts.authorize = bouncerPolicy(() => import('#tests/helpers/lazy_relation_policy'))

    try {
      const response = await client
        .post(`/admin/posts/${post.id}/relations/relatedTags/actions/detach`)
        .withInertia()
        .header('Referer', `/admin/posts/${post.id}/edit`)
        .withCsrfToken()
        .loginAs(admin)
        .json({ recordId: tag.id, context: 'table' })
      response.assertStatus(200)
      assertActionFlash(response, { error: 'No detaching' })
      assertActionRedirect(response, { back: true })
      assert.equal(Number((await pivotRow(post.id, tag.id))?.order), 2)
    } finally {
      posts.authorize = previous
    }
  })

  test('a lazy policy that denies attach flashes the denial and writes nothing', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const tag = await Tag.create({ name: 'News' })
    const posts = dashkit.get('posts')
    const previous = posts.authorize
    posts.authorize = bouncerPolicy(() => import('#tests/helpers/lazy_relation_policy'))

    try {
      const response = await client
        .post(`/admin/posts/${post.id}/relations/relatedTags/actions/attach`)
        .withInertia()
        .header('Referer', '/admin/posts')
        .withCsrfToken()
        .loginAs(admin)
        .json({ recordIds: [tag.id], context: 'table' })
      response.assertStatus(200)
      assertActionFlash(response, { error: 'No attaching' })
      assertActionRedirect(response, { back: true })
      assert.isNull(await pivotRow(post.id, tag.id))
    } finally {
      posts.authorize = previous
    }
  })

  test('a policy without attach falls back to update', async ({ client, assert }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const tag = await Tag.create({ name: 'News' })
    const posts = dashkit.get('posts')
    const previous = posts.authorize
    posts.authorize = bouncerPolicy(
      class NoAttachPolicy extends BasePolicy {
        viewAny() {
          return true
        }

        view() {
          return true
        }

        create() {
          return true
        }

        /** The index checks this per row. Attach still falls through to update. */
        delete() {
          return true
        }

        changeAuthor() {
          return true
        }

        update() {
          return AuthorizationResponse.deny('Locked post')
        }
      }
    )

    try {
      const response = await client
        .post(`/admin/posts/${post.id}/relations/relatedTags/actions/attach`)
        .withInertia()
        .header('Referer', '/admin/posts')
        .withCsrfToken()
        .loginAs(admin)
        .json({ recordIds: [tag.id], context: 'table' })
      response.assertStatus(200)
      assert.equal(
        (response.inertiaProps as { flash?: { error?: string } }).flash?.error,
        'Locked post'
      )
      assert.isNull(await pivotRow(post.id, tag.id))
    } finally {
      posts.authorize = previous
    }
  })

  test('an unknown resource on the relation action route returns 404', async ({ client, assert }) => {
    const admin = await createAdmin()

    const index = await client.get('/admin/does-not-exist').loginAs(admin)
    const action = await client
      .post('/admin/does-not-exist/1/relations/relatedTags/actions/attach')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordIds: ['1'], context: 'table' })

    action.assertStatus(404)
    assert.deepEqual(action.body(), index.body())
  })

  test('a Lucid relation that is not manyToMany throws at definition', ({ assert }) => {
    assert.throws(
      () =>
        defineResource({
          name: 'bad-posts',
          source: new LucidSource(Post),
          transformer: () => ({}),
          validator: vine.object({}),
          form: () => [],
          relations: () => [
            relation.belongsToMany('author', { resource: 'tags', recordTitle: 'name' }),
          ],
        }),
      /not manyToMany/
    )
  })

  test('a pivot field outside pivotColumns throws at definition', ({ assert }) => {
    assert.throws(
      () =>
        defineResource({
          name: 'bad-pivot',
          source: new LucidSource(Post),
          transformer: () => ({}),
          validator: vine.object({}),
          form: () => [],
          relations: () => [
            relation.belongsToMany('relatedTags', {
              resource: 'tags',
              recordTitle: 'name',
              pivot: [field.number('nope')],
            }),
          ],
        }),
      /pivot field "nope"/
    )
  })
})

const execFileAsync = exec

test.group('make:dashkit:relation-manager', () => {
  test('writes attach, detach, and bulk detach when --attach is set', async ({ assert }) => {
    const relative = 'app/admin/relations/posts_tags_relation.ts'
    const path = app.makePath(relative)
    await rm(path, { force: true })
    try {
      await execFileAsync(process.execPath, [
        'ace',
        'make:dashkit:relation-manager',
        'Post',
        'tags',
        'name',
        '--attach',
      ], { cwd: app.makePath('.') })
      const contents = await readFile(path, 'utf8')
      assert.equal(
        contents,
        `import { actions, relation } from '@tzelonpulse/dashkit'

export default relation.belongsToMany('tags', {
  resource: 'tags',
  recordTitle: 'name',
})
  .actions(() => [actions.attach(), actions.detach(), actions.bulkDetach()])
`
      )
    } finally {
      await rm(path, { force: true })
    }
  })

  test('omits attach actions without the flag', async ({ assert }) => {
    const relative = 'app/admin/relations/posts_labels_relation.ts'
    const path = app.makePath(relative)
    await rm(path, { force: true })
    try {
      await execFileAsync(process.execPath, [
        'ace',
        'make:dashkit:relation-manager',
        'Post',
        'labels',
        'title',
      ], { cwd: app.makePath('.') })
      assert.equal(
        await readFile(path, 'utf8'),
        `import { relation } from '@tzelonpulse/dashkit'

export default relation.belongsToMany('labels', {
  resource: 'labels',
  recordTitle: 'title',
})
`
      )
    } finally {
      await rm(path, { force: true })
    }
  })

  test('refuses to overwrite and exits 1', async ({ assert }) => {
    const relative = 'app/admin/relations/posts_topics_relation.ts'
    const path = app.makePath(relative)
    await rm(path, { force: true })
    try {
      await execFileAsync(process.execPath, [
        'ace',
        'make:dashkit:relation-manager',
        'Post',
        'topics',
        'name',
      ], { cwd: app.makePath('.') })
      try {
        await execFileAsync(process.execPath, [
          'ace',
          'make:dashkit:relation-manager',
          'Post',
          'topics',
          'name',
        ], { cwd: app.makePath('.') })
        assert.fail('expected the second run to exit 1')
      } catch (error) {
        assert.equal((error as { code?: number }).code, 1)
      }
    } finally {
      await rm(path, { force: true })
    }
  })
})
