import { test } from '@japa/runner'
import { ScopedSource, type DataSource, type ListParams } from '../src/index.ts'

interface Row {
  id: number
  postId: number
  body: string
}

test.group('ScopedSource', () => {
  test('forces the foreign key on list, create, and update, and hides other owners', async ({
    assert,
  }) => {
    const rows: Row[] = [
      { id: 1, postId: 7, body: 'mine' },
      { id: 2, postId: 8, body: 'theirs' },
    ]
    const calls: Array<{ method: string; args: unknown }> = []

    const inner: DataSource<Row> = {
      async list(params: ListParams) {
        calls.push({ method: 'list', args: params })
        const filtered = rows.filter((row) => {
          const wanted = params.filters?.postId
          return wanted === undefined || row.postId === wanted
        })
        return { rows: filtered, total: filtered.length, page: params.page, perPage: params.perPage }
      },
      async find(id) {
        return rows.find((row) => row.id === Number(id)) ?? null
      },
      async create(input) {
        calls.push({ method: 'create', args: input })
        return { id: 3, postId: input.postId as number, body: input.body as string }
      },
      async update(id, input) {
        calls.push({ method: 'update', args: { id, input } })
        return { id: Number(id), postId: input.postId as number, body: input.body as string }
      },
      async delete(id) {
        calls.push({ method: 'delete', args: id })
      },
    }

    const scoped = new ScopedSource(inner, 'postId', 7)

    const page = await scoped.list({ page: 1, perPage: 15, filters: { status: 'pending' } })
    assert.deepEqual(
      page.rows.map((row) => row.id),
      [1]
    )
    assert.deepEqual(calls[0], {
      method: 'list',
      args: { page: 1, perPage: 15, filters: { status: 'pending', postId: 7 } },
    })

    assert.isNull(await scoped.find(2))
    assert.equal((await scoped.find(1))?.body, 'mine')

    await scoped.create({ body: 'new', postId: 8 })
    assert.deepEqual(calls[1], { method: 'create', args: { body: 'new', postId: 7 } })

    await scoped.update(1, { body: 'edited', postId: 8 })
    assert.deepEqual(calls[2], {
      method: 'update',
      args: { id: 1, input: { body: 'edited', postId: 7 } },
    })

    await assert.rejects(() => scoped.update(2, { body: 'nope' }))
    await assert.rejects(() => scoped.delete(2))

    await scoped.delete(1)
    assert.deepEqual(calls[3], { method: 'delete', args: 1 })
  })
})
