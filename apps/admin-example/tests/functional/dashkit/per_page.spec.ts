import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import testUtils from '@adonisjs/core/services/test_utils'
import { column, defineResource, LucidSource } from '@tzelonpulse/dashkit'
import dashkit from '@tzelonpulse/dashkit/services/main'
import Post from '#models/post'
import User from '#models/user'

test.group('Dashkit per-page options', (group) => {
  group.setup(async () => {
    await testUtils.db().migrate()
    if (dashkit.has('page-sizes')) return
    dashkit.register([
      defineResource({
        name: 'page-sizes',
        nav: { hidden: true },
        source: new LucidSource(Post, { searchable: ['title'] }),
        perPageOptions: [5, 10, 25],
        defaultPerPage: 10,
        transformer: (post) => ({ title: post.title, status: post.status }),
        validator: vine.object({ title: vine.string() }),
        form: () => [],
        table: () => [column('title').sortable(), column('status').badge()],
        filters: (filter) => [
          filter.select('status').options([
            { value: 'draft', label: 'Draft' },
            { value: 'published', label: 'Published' },
          ]),
        ],
      }),
      defineResource({
        name: 'page-size-default',
        nav: { hidden: true },
        source: new LucidSource(Post),
        defaultPerPage: 25,
        transformer: (post) => ({ title: post.title }),
        validator: vine.object({ title: vine.string() }),
        form: () => [],
        table: () => [column('title')],
      }),
    ])
  })
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  async function createAdmin() {
    return User.create({
      fullName: 'Admin',
      email: 'admin@example.com',
      password: 'secret-password',
    })
  }

  async function createPosts() {
    await Post.createMany(
      Array.from({ length: 12 }, (_, index) => ({
        title: `Sized ${String(index + 1).padStart(2, '0')}`,
        body: null,
        status: index < 4 ? ('published' as const) : ('draft' as const),
        publishedAt: null,
      }))
    )
  }

  test('a declared size is applied, and anything else falls back to the default', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    await createPosts()

    const defaults = await client.get('/admin/page-sizes').withInertia().loginAs(admin)
    const defaultTable = defaults.inertiaProps.table as any
    assert.equal(defaultTable.pagination.perPage, 10)
    assert.equal(defaultTable.pagination.total, 12)
    assert.equal(defaultTable.pagination.lastPage, 2)
    assert.lengthOf(defaultTable.rows, 10)
    assert.deepEqual(defaultTable.pagination.options, [5, 10, 25])
    assert.equal(defaultTable.pagination.defaultPerPage, 10)

    const sized = await client.get('/admin/page-sizes').qs({ perPage: 5 }).withInertia().loginAs(admin)
    const sizedTable = sized.inertiaProps.table as any
    assert.equal(sizedTable.pagination.perPage, 5)
    assert.equal(sizedTable.pagination.lastPage, 3)
    assert.lengthOf(sizedTable.rows, 5)

    const rejected = await client
      .get('/admin/page-sizes')
      .qs({ perPage: '7' })
      .withInertia()
      .loginAs(admin)
    assert.equal((rejected.inertiaProps.table as any).pagination.perPage, 10)
    assert.lengthOf((rejected.inertiaProps.table as any).rows, 10)
  })

  test('search, filter, sort, and page keep the declared size', async ({ client, assert }) => {
    const admin = await createAdmin()
    await createPosts()

    const searched = await client
      .get('/admin/page-sizes')
      .qs({ perPage: 5, q: 'sized 0' })
      .withInertia()
      .loginAs(admin)
    const searchTable = searched.inertiaProps.table as any
    assert.equal(searchTable.pagination.perPage, 5)
    assert.equal(searchTable.pagination.total, 9)
    assert.lengthOf(searchTable.rows, 5)

    const filtered = await client
      .get('/admin/page-sizes')
      .qs({ perPage: 5, filter: { status: 'published' } })
      .withInertia()
      .loginAs(admin)
    const filterTable = filtered.inertiaProps.table as any
    assert.equal(filterTable.pagination.perPage, 5)
    assert.equal(filterTable.pagination.total, 4)
    assert.lengthOf(filterTable.rows, 4)

    const sorted = await client
      .get('/admin/page-sizes')
      .qs({ perPage: 5, sort: 'title', dir: 'asc', page: 2 })
      .withInertia()
      .loginAs(admin)
    const sortTable = sorted.inertiaProps.table as any
    assert.equal(sortTable.pagination.perPage, 5)
    assert.equal(sortTable.pagination.page, 2)
    assert.equal(sortTable.rows[0].values.title, 'Sized 06')
  })

  test('an unconfigured resource rejects negatives and floats and caps at 100', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    async function perPage(value: unknown) {
      const response = await client
        .get('/admin/posts')
        .qs({ perPage: value })
        .withInertia()
        .loginAs(admin)
      return (response.inertiaProps.table as any).pagination
    }

    const negative = await perPage('-5')
    assert.equal(negative.perPage, 15)
    assert.notProperty(negative, 'options')
    assert.notProperty(negative, 'defaultPerPage')

    const fraction = await perPage('2.5')
    assert.equal(fraction.perPage, 15)

    const capped = await perPage('500')
    assert.equal(capped.perPage, 100)

    const kept = await perPage('5')
    assert.equal(kept.perPage, 5)

    const index = await client
      .get('/admin/posts')
      .qs({ perPage: 5, rel: { perPage: 10 } })
      .withInertia()
      .loginAs(admin)
    assert.equal((index.inertiaProps.table as any).pagination.perPage, 5)
  })

  test('a default without options is echoed and used as the fallback', async ({ client, assert }) => {
    const admin = await createAdmin()
    await createPosts()

    const plain = await client.get('/admin/page-size-default').withInertia().loginAs(admin)
    const pagination = (plain.inertiaProps.table as any).pagination
    assert.equal(pagination.perPage, 25)
    assert.equal(pagination.defaultPerPage, 25)
    assert.notProperty(pagination, 'options')
    assert.lengthOf((plain.inertiaProps.table as any).rows, 12)

    const kept = await client
      .get('/admin/page-size-default')
      .qs({ perPage: 15 })
      .withInertia()
      .loginAs(admin)
    assert.equal((kept.inertiaProps.table as any).pagination.perPage, 15)
    assert.equal((kept.inertiaProps.table as any).pagination.defaultPerPage, 25)

    const rejected = await client
      .get('/admin/page-size-default')
      .qs({ perPage: '-5' })
      .withInertia()
      .loginAs(admin)
    assert.equal((rejected.inertiaProps.table as any).pagination.perPage, 25)
  })
})
