import { test } from '@japa/runner'
import { loadRelationOptions, relationChoiceLabel } from '../src/client/relation_search.ts'

test.group('relation search', () => {
  test('an older response does not replace the newer list', async ({ assert }) => {
    const pending = new Map<string, (rows: unknown) => void>()
    const fetchImpl = (async (input: string | URL) => {
      const url = new URL(String(input), 'http://test.local')
      const query = url.searchParams.get('q') ?? ''
      const rows = await new Promise<unknown>((resolve) => {
        pending.set(query, resolve)
      })
      return new Response(JSON.stringify(rows), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }) as typeof fetch

    const older = new AbortController()
    const olderResult = loadRelationOptions('/admin/posts/filter-rel/authorId', 'Da', older.signal, fetchImpl)
    const newer = new AbortController()
    older.abort()
    const newerResult = loadRelationOptions('/admin/posts/filter-rel/authorId', 'Dan', newer.signal, fetchImpl)

    pending.get('Dan')?.([{ value: 2, label: 'Dana Levi' }])
    pending.get('Da')?.([{ value: 9, label: 'Damon' }])

    assert.isNull(await olderResult)
    assert.deepEqual(await newerResult, [{ value: 2, label: 'Dana Levi' }])
  })

  test('a chip uses the resolved label, then the picked label, then the raw id', ({ assert }) => {
    assert.equal(relationChoiceLabel('1', { '1': 'Acme' }, undefined), 'Acme')
    assert.equal(relationChoiceLabel('1', {}, [{ value: 1, label: 'Acme' }]), 'Acme')
    assert.equal(relationChoiceLabel('1', {}, undefined), '1')
    assert.equal(relationChoiceLabel('_none', {}, undefined, 'No brand'), 'No brand')
  })
})
