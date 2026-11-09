import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'
import { productListRequests } from '#tests/helpers/products_stub'

interface GroupPayload {
  value: string | null
  title: string
}

interface GroupedRow {
  id: number
  values: { title?: string; name?: string; category?: string; status?: string | null }
  __group?: GroupPayload
}

interface GroupedTable {
  rows: GroupedRow[]
  sort: { key: string; dir: string } | null
  group: { key: string; dir: string } | null
  columns: Array<{ key: string; sortable: boolean }>
  summaries?: Record<string, Array<{ kind: string; value: number | null }>>
}

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

function post(row: {
  title: string
  status: 'draft' | 'published' | null
  price?: string | null
  authorId?: number | null
}) {
  return Post.create({
    title: row.title,
    body: null,
    status: row.status,
    publishedAt: null,
    visibility: 'public',
    price: row.price ?? null,
    authorId: row.authorId ?? null,
  })
}

test.group('Dashkit table grouping', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('rows are ordered by group, then by the user sort inside each group', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    await post({ title: 'Mango', status: 'draft', price: '10.00' })
    await post({ title: 'Apple', status: 'draft', price: '20.00' })
    await post({ title: 'Pear', status: 'published', price: '40.00' })
    await post({ title: 'Banana', status: 'published', price: '5.00' })

    async function titles(dir: 'asc' | 'desc') {
      const response = await client
        .get('/admin/posts')
        .qs({ group: 'status', sort: 'title', dir, filter: { visibility: '' } })
        .withInertia()
        .loginAs(admin)
      response.assertStatus(200)
      const table = response.inertiaProps.table as GroupedTable
      return table
    }

    const ascending = await titles('asc')
    assert.deepEqual(
      ascending.rows.map((row) => row.values.title),
      ['Apple', 'Mango', 'Banana', 'Pear']
    )
    assert.deepEqual(
      ascending.rows.map((row) => row.__group),
      [
        { value: 'draft', title: 'draft' },
        { value: 'draft', title: 'draft' },
        { value: 'published', title: 'published' },
        { value: 'published', title: 'published' },
      ]
    )
    assert.equal(
      ascending.summaries?.price?.find((item) => item.kind === 'sum')?.value,
      75
    )

    const descending = await titles('desc')
    assert.deepEqual(
      descending.rows.map((row) => row.values.title),
      ['Mango', 'Apple', 'Pear', 'Banana']
    )
  })

  test('the null group is last for ascending and descending', async ({ client, assert }) => {
    const admin = await createAdmin()
    await post({ title: 'Amy', status: 'draft' })
    await post({ title: 'Zed', status: 'published' })
    await post({ title: 'No status', status: null })

    async function titles(groupDir: 'asc' | 'desc') {
      const response = await client
        .get('/admin/posts')
        .qs({ group: 'status', groupDir, filter: { visibility: '' } })
        .withInertia()
        .loginAs(admin)
      response.assertStatus(200)
      const table = response.inertiaProps.table as GroupedTable
      return table.rows.map((row) => ({ title: row.values.title, group: row.__group?.title }))
    }

    assert.deepEqual(await titles('asc'), [
      { title: 'Amy', group: 'draft' },
      { title: 'Zed', group: 'published' },
      { title: 'No status', group: 'None' },
    ])
    assert.deepEqual(await titles('desc'), [
      { title: 'Zed', group: 'published' },
      { title: 'Amy', group: 'draft' },
      { title: 'No status', group: 'None' },
    ])
  })

  test('paging stays stable across a page boundary inside one group', async ({ client, assert }) => {
    const admin = await createAdmin()
    const first = await post({ title: 'Same', status: 'draft' })
    const second = await post({ title: 'Same', status: 'draft' })
    const third = await post({ title: 'Zebra', status: 'draft' })

    async function ids(page: number) {
      const response = await client
        .get('/admin/posts')
        .qs({
          group: 'status',
          sort: 'title',
          dir: 'asc',
          perPage: 1,
          page,
          filter: { visibility: '' },
        })
        .withInertia()
        .loginAs(admin)
      response.assertStatus(200)
      const table = response.inertiaProps.table as GroupedTable
      assert.isTrue(table.rows.every((row) => row.__group?.value === 'draft'))
      return table.rows.map((row) => row.id)
    }

    assert.deepEqual(await ids(1), [first.id])
    assert.deepEqual(await ids(2), [second.id])
    assert.deepEqual(await ids(3), [third.id])
    assert.deepEqual(await ids(1), [first.id])
  })

  test('a preloaded author titles the group and a null author is None', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const dana = await User.create({
      fullName: 'Dana Levi',
      email: 'dana-group@example.com',
      password: 'secret-password',
    })
    await post({ title: 'Owned', status: 'draft', authorId: dana.id })
    await post({ title: 'Orphan', status: 'draft', authorId: null })

    const response = await client
      .get('/admin/posts')
      .qs({ group: 'authorId', filter: { visibility: '' } })
      .withInertia()
      .loginAs(admin)
    response.assertStatus(200)
    const table = response.inertiaProps.table as GroupedTable
    assert.deepEqual(
      table.rows.map((row) => ({ title: row.values.title, group: row.__group })),
      [
        { title: 'Owned', group: { value: String(dana.id), title: 'Dana Levi' } },
        { title: 'Orphan', group: { value: null, title: 'None' } },
      ]
    )
  })

  test('an ApiSource group is sent as sort and the user sort is dropped', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const before = productListRequests.length
    const response = await client
      .get('/admin/products')
      .qs({ group: 'category', sort: 'name', dir: 'desc', perPage: 7 })
      .withInertia()
      .loginAs(admin)
    response.assertStatus(200)
    const table = response.inertiaProps.table as GroupedTable

    const listUrl = productListRequests.slice(before).find((url) => url.includes('limit=7'))
    assert.exists(listUrl)
    assert.include(listUrl!, 'sort=category')
    assert.include(listUrl!, 'dir=asc')
    assert.notInclude(listUrl!, 'sort=name')
    assert.notInclude(listUrl!, 'dir=desc')

    assert.isNull(table.sort)
    assert.deepEqual(table.group, { key: 'category', dir: 'asc' })
    assert.isFalse(table.columns.find((column) => column.key === 'name')?.sortable)
    assert.equal(table.rows[0]?.values.name, 'Keyboard')
    assert.notProperty(table, 'summaries')
  })
})
