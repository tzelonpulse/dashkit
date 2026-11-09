import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from '@japa/runner'
import { allowConsole } from '#tests/helpers/console_guard'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'
import { findSchemaNode } from '#tests/helpers/find_schema_node'

const FIXTURE = new URL('../../fixtures/pixel.png', import.meta.url).pathname

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

async function createPost(coverImage: string | null = null) {
  return Post.create({
    title: 'Covered',
    body: null,
    status: 'draft',
    publishedAt: null,
    coverImage,
  })
}

async function uploadFixture(client: any, admin: InstanceType<typeof User>) {
  const response = await client
    .post('/admin/uploads')
    .withCsrfToken()
    .loginAs(admin)
    .file('file', FIXTURE)
  response.assertStatus(200)
  return response.body() as { token: string; name: string; mime: string; previewUrl: string }
}

async function fileExists(path: string) {
  return Boolean(await stat(path).catch(() => null))
}

test.group('Dashkit uploads', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('upload returns a token and the preview streams the temp file', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()

    const stored = await uploadFixture(client, admin)
    assert.match(stored.token, /^upl_/)
    assert.equal(stored.mime, 'image/png')
    assert.equal(stored.previewUrl, `/admin/uploads/${stored.token}/preview`)

    const preview = await client.get(stored.previewUrl).loginAs(admin)
    preview.assertStatus(200)
    preview.assertHeader('content-type', 'image/png')
  })

  test('update promotes the token to a permanent key inside the persist', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await createPost()
    const stored = await uploadFixture(client, admin)

    const response = await client
      .put(`/admin/posts/${post.id}`)
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({ title: 'Covered', status: 'draft', publishedAt: null, coverImage: stored.token })

    response.assertStatus(200)
    await post.refresh()

    // value is now a permanent key, not the token
    assert.notMatch(post.coverImage!, /^upl_/)
    assert.match(post.coverImage!, /^posts\//)
    assert.isTrue(await fileExists(join(app.makePath('storage/uploads'), post.coverImage!)))

    // and it serves through the files endpoint
    const served = await client.get(`/admin/files/${post.coverImage}`).loginAs(admin)
    served.assertStatus(200)
  })

  test('replacing the file deletes the old permanent one; removing sets null', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await createPost()

    const first = await uploadFixture(client, admin)
    await client
      .put(`/admin/posts/${post.id}`)
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({ title: 'Covered', status: 'draft', publishedAt: null, coverImage: first.token })
    await post.refresh()
    const firstKey = post.coverImage!
    const firstPath = join(app.makePath('storage/uploads'), firstKey)

    // replace
    const second = await uploadFixture(client, admin)
    await client
      .put(`/admin/posts/${post.id}`)
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({ title: 'Covered', status: 'draft', publishedAt: null, coverImage: second.token })
    await post.refresh()

    assert.notEqual(post.coverImage, firstKey)
    assert.isFalse(await fileExists(firstPath))

    // remove
    const secondPath = join(app.makePath('storage/uploads'), post.coverImage!)
    await client
      .put(`/admin/posts/${post.id}`)
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({ title: 'Covered', status: 'draft', publishedAt: null, coverImage: null })
    await post.refresh()

    assert.isNull(post.coverImage)
    assert.isFalse(await fileExists(secondPath))
  })

  test('edit schema resolves valuePreviewUrl for a stored cover image', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await createPost('posts/some-key.png')

    const response = await client.get(`/admin/posts/${post.id}/edit`).withInertia().loginAs(admin)

    const schema = response.inertiaProps.schema as any
    const fileField = findSchemaNode(schema.layout, 'coverImage')

    assert.equal(fileField.type, 'file')
    assert.equal(fileField.valuePreviewUrl, '/admin/files/posts/some-key.png')
    assert.deepEqual(fileField.upload, { endpoint: '/admin/uploads' })
  })

  test('path traversal on the files endpoint is rejected', async ({ client, assert }) => {
    // Vite logs when the traversal path falls outside its fs allow list. The assertion is the status.
    allowConsole(/Vite serving allow list|server-fs-allow/)
    const admin = await createAdmin()

    const response = await client.get('/admin/files/../../.env').loginAs(admin)
    // router or handler may deny differently (400/403/404) — never serve it
    assert.oneOf(response.status(), [400, 403, 404])
  })
})
