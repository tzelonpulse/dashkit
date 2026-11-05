import { test } from '@japa/runner'
import { startProductsStub } from '#tests/helpers/products_stub'

test.group('products stub clock', () => {
  test('two creates share a fixed stamp and an update changes only updatedAt', async ({ assert }) => {
    const createdStamp = new Date('2026-04-01T00:00:00.000Z')
    const updatedStamp = new Date('2026-04-02T00:00:00.000Z')
    let current = createdStamp
    await using stub = await startProductsStub({ now: () => current })

    async function create(name: string) {
      const response = await fetch(stub.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      assert.equal(response.status, 201)
      return (await response.json()) as {
        id: number
        name: string
        createdAt: string
        updatedAt: string
      }
    }

    const first = await create('Alpha')
    const second = await create('Beta')
    const shared = createdStamp.toISOString()
    assert.equal(first.createdAt, shared)
    assert.equal(first.updatedAt, shared)
    assert.equal(second.createdAt, shared)
    assert.equal(second.updatedAt, shared)

    current = updatedStamp
    const response = await fetch(`${stub.url}/${first.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    })
    assert.equal(response.status, 200)
    const updated = (await response.json()) as typeof first
    assert.deepEqual(updated, { ...first, updatedAt: updatedStamp.toISOString() })
  })
})
