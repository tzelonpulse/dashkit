import { readFile, writeFile, access, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from '@japa/runner'
import { UploadService } from '../src/index.ts'
import { openUploadDir } from './upload_dir.ts'

async function makeService(ttlMs = 60_000, now?: () => number) {
  const dir = await openUploadDir()
  return {
    service: new UploadService({
      tmpDir: join(dir.root, 'tmp'),
      permanentDir: join(dir.root, 'files'),
      ttlMs,
      now,
    }),
    root: dir.root,
    [Symbol.asyncDispose]: () => dir[Symbol.asyncDispose](),
  }
}

async function exists(path: string) {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

test.group('UploadService', () => {
  test('store issues a token and keeps sidecar metadata; info() reads it back', async ({
    assert,
  }) => {
    await using fixture = await makeService()
    const { service, root } = fixture
    await mkdir(join(root, 'incoming'), { recursive: true })
    const incoming = join(root, 'incoming', 'photo.jpg')
    await writeFile(incoming, 'fake-image-bytes')

    const stored = await service.store(incoming, {
      name: 'photo.jpg',
      mime: 'image/jpeg',
      size: 16,
    })

    assert.match(stored.token, /^upl_/)
    assert.isTrue(service.isTempToken(stored.token))
    assert.isFalse(service.isTempToken('avatars/abc.jpg'))

    const info = await service.info(stored.token)
    assert.equal(info?.name, 'photo.jpg')
    assert.equal(info?.mime, 'image/jpeg')
    assert.isTrue(await exists(info!.path))
  })

  test('promote moves temp → permanent, returns the key, and is a no-op on permanent keys', async ({
    assert,
  }) => {
    await using fixture = await makeService()
    const { service, root } = fixture
    await mkdir(join(root, 'incoming'), { recursive: true })
    const incoming = join(root, 'incoming', 'photo.jpg')
    await writeFile(incoming, 'fake-image-bytes')
    const stored = await service.store(incoming, {
      name: 'photo.jpg',
      mime: 'image/jpeg',
      size: 16,
    })

    const key = await service.promote(stored.token, { dir: 'avatars' })

    assert.match(key, /^avatars\//)
    assert.equal(await readFile(join(root, 'files', key), 'utf-8'), 'fake-image-bytes')
    // temp metadata gone → token no longer resolvable
    assert.isNull(await service.info(stored.token))

    // permanent keys pass through untouched (unchanged on edit)
    assert.equal(await service.promote(key, { dir: 'avatars' }), key)
  })

  test('promote throws loudly for an unknown or expired token', async ({ assert }) => {
    await using fixture = await makeService()
    const { service } = fixture
    await assert.rejects(() => service.promote('upl_nonsense', { dir: 'avatars' }))
  })

  test('pruneExpired deletes expired temp files, keeps fresh ones', async ({ assert }) => {
    let t = 1_000
    await using fixture = await makeService(50, () => t)
    const { service, root } = fixture
    await mkdir(join(root, 'incoming'), { recursive: true })
    const oldFile = join(root, 'incoming', 'old.jpg')
    await writeFile(oldFile, 'old')
    const expired = await service.store(oldFile, { name: 'old.jpg', mime: 'image/jpeg', size: 3 })
    assert.equal((await service.info(expired.token))?.expiresAt, 1_050)

    t += 51

    const freshFile = join(root, 'incoming', 'fresh.jpg')
    await writeFile(freshFile, 'fresh')
    const fresh = await service.store(freshFile, {
      name: 'fresh.jpg',
      mime: 'image/jpeg',
      size: 5,
    })
    assert.equal((await service.info(fresh.token))?.expiresAt, 1_101)

    const pruned = await service.pruneExpired()

    assert.equal(pruned, 1)
    assert.isNull(await service.info(expired.token))
    assert.isNotNull(await service.info(fresh.token))
  })

  test('pruneExpired deletes a temp file when expiresAt equals now', async ({ assert }) => {
    let t = 1_000
    await using fixture = await makeService(50, () => t)
    const { service, root } = fixture
    await mkdir(join(root, 'incoming'), { recursive: true })
    const file = join(root, 'incoming', 'edge.jpg')
    await writeFile(file, 'edge')
    const stored = await service.store(file, { name: 'edge.jpg', mime: 'image/jpeg', size: 4 })
    assert.equal((await service.info(stored.token))?.expiresAt, 1_050)

    t = 1_050

    assert.equal(await service.pruneExpired(), 1)
    assert.isNull(await service.info(stored.token))
  })

  test('remove deletes a permanent file by key', async ({ assert }) => {
    await using fixture = await makeService()
    const { service, root } = fixture
    await mkdir(join(root, 'incoming'), { recursive: true })
    const incoming = join(root, 'incoming', 'photo.jpg')
    await writeFile(incoming, 'bytes')
    const stored = await service.store(incoming, { name: 'p.jpg', mime: 'image/jpeg', size: 5 })
    const key = await service.promote(stored.token, { dir: 'avatars' })

    await service.remove(key)

    assert.isFalse(await exists(join(root, 'files', key)))
  })
})
