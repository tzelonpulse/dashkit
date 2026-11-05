import { test } from '@japa/runner'
import { resolveFileUrl } from '../src/index.ts'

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
})
