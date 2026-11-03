import { test } from '@japa/runner'
import vine from '@vinejs/vine'
import { buildForm, defineResource, field, resolveFileUrl, type DataSource } from '../src/index.ts'

test.group('resolveFileUrl', () => {
  test('temp tokens, stored keys, absolute URLs, and null', ({ assert }) => {
    assert.equal(resolveFileUrl('/admin', 'upl_abc'), null)
    assert.equal(resolveFileUrl('/admin', ''), null)
    assert.equal(resolveFileUrl('/admin', null), null)
    assert.equal(resolveFileUrl('/admin', undefined), null)
    assert.equal(resolveFileUrl('/admin/', 'posts/pixel.png'), '/admin/files/posts/pixel.png')
    assert.equal(resolveFileUrl('/admin', 'https://cdn.example.com/a.png'), 'https://cdn.example.com/a.png')
    assert.equal(resolveFileUrl('/admin', 'http://cdn.example.com/a.png'), 'http://cdn.example.com/a.png')
    assert.equal(resolveFileUrl('/admin', '/covers/a.png'), '/covers/a.png')
  })

  test('the file field preview uses the same helper', async ({ assert }) => {
    const resource = defineResource<{ id: number; cover: unknown }>({
      name: 'posts',
      source: {} as DataSource<{ id: number; cover: unknown }>,
      transformer: (row) => ({ cover: row.cover }),
      validator: vine.compile(vine.object({})),
      form: () => [field.file('cover')],
    })

    const samples = ['posts/a.png', 'upl_abc', 'https://cdn.example.com/a.png', '/covers/a.png', null, '']

    for (const cover of samples) {
      const schema = await buildForm(resource, {
        operation: 'edit',
        record: { id: 1, cover },
        prefix: '/admin/',
      })
      const node = schema.layout[0] as { valuePreviewUrl: string | null }
      assert.equal(node.valuePreviewUrl, resolveFileUrl('/admin/', cover))
    }
  })
})
