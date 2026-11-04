import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { defineResource, field, type DataSource } from '../src/index.ts'

test.group('validator normalization', () => {
  test('accepts a raw vine schema and compiles it once at definition time', async ({
    assert,
  }) => {
    const resource = defineResource({
      name: 'posts',
      source: {} as DataSource,
      transformer: (record) => record as Record<string, unknown>,
      // raw schema — no vine.compile()
      validator: vine.object({ title: vine.string().maxLength(10) }),
      form: () => [field.text('title')],
    })

    // normalized to a compiled validator: usable by request.validateUsing
    const compiled = resource.validator as {
      validate(data: unknown): Promise<unknown>
      toJSONSchema(): unknown
    }
    // oxlint-disable-next-line typescript/unbound-method -- the assertion checks that validate exists; it does not call it
    assert.isFunction(compiled.validate)

    // and it actually validates
    await assert.rejects(() => compiled.validate({ title: 'way too long a title' }))
    assert.deepEqual(await compiled.validate({ title: 'short' }), { title: 'short' })
  })

  test('passes a pre-compiled validator through untouched', ({ assert }) => {
    const precompiled = vine.compile(vine.object({ title: vine.string() }))

    const resource = defineResource({
      name: 'posts',
      source: {} as DataSource,
      transformer: (record) => record as Record<string, unknown>,
      validator: precompiled,
      form: () => [],
    })

    assert.strictEqual(resource.validator, precompiled)
  })
})
