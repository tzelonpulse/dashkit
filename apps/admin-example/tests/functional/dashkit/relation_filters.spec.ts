import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import { filter, parseFilterInput } from '@tzelonpulse/dashkit'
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

function post(title: string, authorId: number | null) {
  return {
    title,
    body: null,
    status: 'draft' as const,
    publishedAt: null,
    visibility: 'public' as const,
    authorId,
  }
}

test.group('Dashkit relation filters', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('author id filters posts, and the chip label is resolved in one query', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const dana = await User.create({
      fullName: 'Dana Levi',
      email: 'dana@example.com',
      password: 'x',
    })
    const sam = await User.create({
      fullName: 'Sam Rivera',
      email: 'sam@example.com',
      password: 'x',
    })
    await Post.createMany([
      post("Dana's post", dana.id),
      post("Sam's post", sam.id),
      post('Someone else', admin.id),
    ])

    const knex = db.connection().getReadClient()
    const sqls: Array<{ sql: string; bindings: unknown[] }> = []
    const onQuery = (query: { sql: string; bindings?: unknown[] }) => {
      sqls.push({ sql: query.sql, bindings: query.bindings ?? [] })
    }
    knex.on('query', onQuery)

    let response
    try {
      response = await client
        .get('/admin/posts')
        .qs({ filter: { authorId: [String(dana.id), String(sam.id)] } })
        .withInertia()
        .loginAs(admin)
    } finally {
      knex.off('query', onQuery)
    }

    const table = response!.inertiaProps.table as any
    assert.deepEqual(table.filters.authorId, [String(dana.id), String(sam.id)])
    assert.deepEqual(
      table.rows.map((row: { values: { title: string } }) => row.values.title).sort(),
      ["Dana's post", "Sam's post"]
    )

    const spec = table.meta.filters.find((item: { key: string }) => item.key === 'authorId')
    assert.equal(spec.type, 'relation')
    assert.isTrue(spec.searchable)
    assert.isTrue(spec.preload)
    assert.isTrue(spec.multiple)
    assert.equal(spec.emptyOption.label, 'No author')
    assert.equal(spec.optionsUrl, '/admin/posts/filter-rel/authorId')
    assert.equal(spec.selectedLabels[String(dana.id)], 'Dana Levi (dana@example.com)')
    assert.equal(spec.selectedLabels[String(sam.id)], 'Sam Rivera (sam@example.com)')
    assert.isAtMost(spec.options.length, 20)

    const labelLookups = sqls.filter(
      (query) => /users/i.test(query.sql) && /\sin\s*\(/i.test(query.sql)
    )
    assert.lengthOf(labelLookups, 1)
    const bound = labelLookups[0].bindings.map(String)
    assert.include(bound, String(dana.id))
    assert.include(bound, String(sam.id))
  })

  test('a non-integer, deleted, or out-of-scope id is dropped and not echoed', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const hidden = await User.create({
      fullName: 'Dan Hidden',
      email: 'dan@excluded.test',
      password: 'x',
    })
    const ghost = await User.create({
      fullName: 'Gone User',
      email: 'gone@example.com',
      password: 'x',
    })
    const ghostId = ghost.id
    await ghost.delete()
    await Post.create(post('Visible', admin.id))

    const rejected = await client
      .get('/admin/posts')
      .qs({ filter: { authorId: 'abc' } })
      .withInertia()
      .loginAs(admin)
    const rejectedTable = rejected.inertiaProps.table as any
    assert.notProperty(rejectedTable.filters, 'authorId')
    assert.equal(rejectedTable.pagination.total, 1)

    const missing = await client
      .get('/admin/posts')
      .qs({ filter: { authorId: [String(ghostId), String(hidden.id)] } })
      .withInertia()
      .loginAs(admin)
    const missingTable = missing.inertiaProps.table as any
    assert.notProperty(missingTable.filters, 'authorId')
    assert.equal(missingTable.pagination.total, 1)
    const spec = missingTable.meta.filters.find((item: { key: string }) => item.key === 'authorId')
    assert.deepEqual(spec.selectedLabels, {})
  })

  test('_none alone and _none with ids stay inside one group', async ({ client, assert }) => {
    const admin = await createAdmin()
    const dana = await User.create({
      fullName: 'Dana Levi',
      email: 'dana@example.com',
      password: 'x',
    })
    await Post.createMany([
      post('Orphan', null),
      post("Dana's post", dana.id),
      post('Admin post', admin.id),
    ])

    const none = await client
      .get('/admin/posts')
      .qs({ filter: { authorId: '_none' } })
      .withInertia()
      .loginAs(admin)
    const noneTable = none.inertiaProps.table as any
    assert.deepEqual(noneTable.filters.authorId, ['_none'])
    assert.deepEqual(
      noneTable.rows.map((row: { values: { title: string } }) => row.values.title),
      ['Orphan']
    )

    const either = await client
      .get('/admin/posts')
      .qs({ filter: { authorId: ['_none', String(dana.id)] } })
      .withInertia()
      .loginAs(admin)
    const eitherTable = either.inertiaProps.table as any
    assert.deepEqual(eitherTable.filters.authorId, ['_none', String(dana.id)])
    assert.deepEqual(
      eitherTable.rows.map((row: { values: { title: string } }) => row.values.title).sort(),
      ["Dana's post", 'Orphan']
    )

    const parsed = parseFilterInput(
      [filter.relation('authorId').multiple().emptyOption('No author')],
      { authorId: ['_none', String(dana.id)] }
    )
    const query = Post.query().where((builder) => {
      builder.whereILike('title', '%alpha%')
    })
    query.where((sub) => {
      parsed.filterQueries!.authorId(sub, parsed.values.authorId)
    })
    const { sql } = query.toSQL()
    assert.match(sql, /\([^()]*[`"]author_id[`"] is null or [`"]author_id[`"] in \([^()]*\)\)/)
    assert.include(sql, 'title')
    assert.isAbove(sql.indexOf('is null'), sql.toLowerCase().indexOf('title'))
  })

  test('filter-rel uses the filter optionsQuery and the form route does not', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    await User.create({ fullName: 'Dana Levi', email: 'dana@example.com', password: 'x' })
    await User.create({ fullName: 'Dan Hidden', email: 'dan@excluded.test', password: 'x' })

    const filtered = await client
      .get('/admin/posts/filter-rel/authorId')
      .qs({ q: 'dan' })
      .loginAs(admin)
    filtered.assertStatus(200)
    const filteredLabels = (filtered.body() as Array<{ label: string }>).map((item) => item.label)
    assert.deepEqual(filteredLabels, ['Dana Levi (dana@example.com)'])

    const form = await client.get('/admin/posts/rel/authorId').qs({ q: 'dan' }).loginAs(admin)
    form.assertStatus(200)
    const formLabels = (form.body() as Array<{ label: string }>).map((item) => item.label).sort()
    assert.deepEqual(formLabels, ['Dan Hidden', 'Dana Levi'])
  })

  test('products ApiSource forwards brand ids and _none, and loads options from /rel/brandId', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const acme = await client
      .get('/admin/products')
      .qs({ filter: { brandId: ['1'] } })
      .withInertia()
      .loginAs(admin)
    const acmeTable = acme.inertiaProps.table as any
    assert.deepEqual(acmeTable.filters.brandId, ['1'])
    assert.equal(acmeTable.pagination.total, 5)
    assert.isTrue(
      acmeTable.rows.some((row: { values: { name: string } }) => row.values.name === 'Keyboard')
    )
    const spec = acmeTable.meta.filters.find((item: { key: string }) => item.key === 'brandId')
    assert.equal(spec.type, 'relation')
    assert.equal(spec.selectedLabels['1'], 'Acme')
    assert.equal(spec.optionsUrl, '/admin/products/filter-rel/brandId')

    const unbranded = await client
      .get('/admin/products')
      .qs({ filter: { brandId: ['_none'] } })
      .withInertia()
      .loginAs(admin)
    const unbrandedTable = unbranded.inertiaProps.table as any
    assert.deepEqual(unbrandedTable.filters.brandId, ['_none'])
    assert.equal(unbrandedTable.pagination.total, 15)

    const options = await client
      .get('/admin/products/filter-rel/brandId')
      .qs({ q: 'ac' })
      .loginAs(admin)
    options.assertStatus(200)
    assert.deepEqual(options.body(), [{ value: 1, label: 'Acme' }])

    const page = await client.get('/admin/products/filter-rel/brandId').loginAs(admin)
    page.assertStatus(200)
    const brands = page.body() as Array<{ label: string }>
    assert.lengthOf(brands, 20)
    assert.equal(brands[0].label, 'Acme')
    assert.isFalse(brands.some((brand) => brand.label === 'Brand 25'))
  })

  test('an embedded relation table filters by a related record', async ({ client, assert }) => {
    const admin = await createAdmin()
    const dana = await User.create({
      fullName: 'Dana Levi',
      email: 'dana@example.com',
      password: 'x',
    })
    const owner = await Post.create({
      title: 'Owner',
      body: null,
      status: 'published',
      publishedAt: null,
    })
    const other = await Post.create({
      title: 'Other',
      body: null,
      status: 'draft',
      publishedAt: null,
    })
    await Comment.createMany([
      {
        authorName: 'Dana',
        body: 'On this post',
        status: 'pending',
        postId: owner.id,
        authorId: dana.id,
      },
      {
        authorName: 'Anon',
        body: 'Also here',
        status: 'approved',
        postId: owner.id,
        authorId: null,
      },
      {
        authorName: 'Dana',
        body: 'Elsewhere',
        status: 'pending',
        postId: other.id,
        authorId: dana.id,
      },
    ])

    const response = await client
      .get(`/admin/posts/${owner.id}/edit`)
      .qs({ relation: 'comments', rel: { filter: { authorId: String(dana.id) } } })
      .withInertia()
      .loginAs(admin)

    const relations = response.inertiaProps.relations as any
    assert.equal(relations.table.filters.authorId, String(dana.id))
    assert.deepEqual(
      relations.table.rows.map((row: { values: { body: string } }) => row.values.body),
      ['On this post']
    )
    const spec = relations.table.meta.filters.find(
      (item: { key: string }) => item.key === 'authorId'
    )
    assert.equal(spec.type, 'relation')
    assert.equal(spec.optionsUrl, '/admin/comments/filter-rel/authorId')
    assert.equal(spec.selectedLabels[String(dana.id)], 'Dana Levi')
  })

  test('a thrown relation lookup still renders the index', async ({ client, assert }) => {
    const admin = await createAdmin()
    const dana = await User.create({
      fullName: 'Dana Levi',
      email: 'dana@example.com',
      password: 'x',
    })
    await Post.create(post("Dana's post", dana.id))

    const model = User as unknown as { query: (...args: unknown[]) => { whereIn: Function } }
    const original = model.query
    model.query = function query(...args: unknown[]) {
      const builder = original.apply(this, args)
      builder.whereIn = () => {
        throw new Error('relation lookup failed')
      }
      return builder
    }

    try {
      const response = await client
        .get('/admin/posts')
        .qs({ filter: { authorId: String(dana.id) } })
        .withInertia()
        .loginAs(admin)

      response.assertStatus(200)
      const table = response.inertiaProps.table as any
      assert.deepEqual(table.filters.authorId, [String(dana.id)])
      assert.equal(table.pagination.total, 1)
      assert.equal(table.rows[0].values.title, "Dana's post")
      const spec = table.meta.filters.find((item: { key: string }) => item.key === 'authorId')
      assert.deepEqual(spec.selectedLabels, {})
      assert.deepEqual(spec.options, [])
    } finally {
      model.query = original
    }
  })
})
