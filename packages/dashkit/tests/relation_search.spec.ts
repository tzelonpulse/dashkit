import { test } from '@japa/runner'
import {
  initialRelationOptionsState,
  loadRelationOptions,
  relationChoiceLabel,
  relationOptionsReducer,
  shouldFetchRelationOptions,
} from '../src/client/relation_search.ts'

test.group('relation search', () => {
  test('loadRelationOptions returns ok, aborted, and error', async ({ assert }) => {
    const ok = await loadRelationOptions(
      '/rel',
      'dan',
      new AbortController().signal,
      (async () =>
        new Response(JSON.stringify([{ value: 1, label: 'Dana' }]), { status: 200 })) as typeof fetch
    )
    assert.deepEqual(ok, { kind: 'ok', rows: [{ value: 1, label: 'Dana' }] })

    const aborted = new AbortController()
    aborted.abort()
    const abortedResult = await loadRelationOptions(
      '/rel',
      'da',
      aborted.signal,
      (async () => new Response(JSON.stringify([{ value: 9, label: 'Damon' }]), { status: 200 })) as typeof fetch
    )
    assert.deepEqual(abortedResult, { kind: 'aborted' })

    const error = await loadRelationOptions(
      '/rel',
      'dan',
      new AbortController().signal,
      (async () => new Response('nope', { status: 500 })) as typeof fetch
    )
    assert.deepEqual(error, { kind: 'error' })
  })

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
    const olderResult = loadRelationOptions(
      '/admin/posts/filter-rel/authorId',
      'Da',
      older.signal,
      fetchImpl
    )
    const newer = new AbortController()
    older.abort()
    const newerResult = loadRelationOptions(
      '/admin/posts/filter-rel/authorId',
      'Dan',
      newer.signal,
      fetchImpl
    )

    pending.get('Dan')?.([{ value: 2, label: 'Dana Levi' }])
    pending.get('Da')?.([{ value: 9, label: 'Damon' }])

    assert.deepEqual(await olderResult, { kind: 'aborted' })
    assert.deepEqual(await newerResult, { kind: 'ok', rows: [{ value: 2, label: 'Dana Levi' }] })
  })

  test('the reducer ignores an aborted result and clears options on error', ({ assert }) => {
    const loaded = relationOptionsReducer(initialRelationOptionsState([{ value: 1, label: 'Acme' }]), {
      type: 'result',
      result: { kind: 'ok', rows: [{ value: 1, label: 'Acme' }] },
    })
    const ignored = relationOptionsReducer(loaded, {
      type: 'result',
      result: { kind: 'aborted' },
    })
    assert.deepEqual(ignored.options, [{ value: 1, label: 'Acme' }])
    assert.equal(ignored.status, 'loaded')

    const failed = relationOptionsReducer(loaded, {
      type: 'result',
      result: { kind: 'error' },
    })
    assert.equal(failed.status, 'error')
    assert.deepEqual(failed.options, [])
    assert.isFalse(failed.capped)
  })

  test('a preloaded filter does not fetch on open, and the form field does', ({ assert }) => {
    assert.isFalse(shouldFetchRelationOptions(true, ''))
    assert.isTrue(shouldFetchRelationOptions(true, 'dan'))
    // RelationSelectField calls useRelationOptions without a preloaded page,
    // so opening it requests the first page and a failed response clears it.
    assert.isTrue(shouldFetchRelationOptions(false, ''))

    const opened = relationOptionsReducer(initialRelationOptionsState(), { type: 'open' })
    const failed = relationOptionsReducer(opened, { type: 'result', result: { kind: 'error' } })
    assert.isTrue(failed.open)
    assert.equal(failed.status, 'error')
    assert.deepEqual(failed.options, [])
  })

  test('a chip uses the resolved label, then the picked label, then the raw id', ({ assert }) => {
    assert.equal(relationChoiceLabel('1', { '1': 'Acme' }, undefined), 'Acme')
    assert.equal(relationChoiceLabel('1', {}, [{ value: 1, label: 'Acme' }]), 'Acme')
    assert.equal(relationChoiceLabel('1', {}, undefined), '1')
    assert.equal(relationChoiceLabel('_none', {}, undefined, 'No brand'), 'No brand')
  })
})
