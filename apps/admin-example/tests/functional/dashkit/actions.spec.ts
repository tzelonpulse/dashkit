import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Post from '#models/post'
import User from '#models/user'

async function createAdmin() {
  return User.create({
    fullName: 'Admin',
    email: 'admin@example.com',
    password: 'secret-password',
  })
}

async function createPost(authorId: number | null = null) {
  return Post.create({
    title: 'Actionable',
    body: null,
    status: 'draft',
    publishedAt: null,
    authorId,
  })
}

test.group('Dashkit actions', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('edit schema carries the ActionSpecs, with the modal form pre-filled', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const author = await User.create({
      fullName: 'Jordan Vaz',
      email: 'j@example.com',
      password: 'x',
    })
    const post = await createPost(author.id)

    const response = await client.get(`/admin/posts/${post.id}/edit`).withInertia().loginAs(admin)

    const actions = (response.inertiaProps.schema as any).meta.actions
    assert.deepEqual(
      actions.map((spec: any) => spec.name),
      ['delete', 'changeAuthor']
    )
    assert.equal(actions[0].confirm.heading, 'Delete post?')

    const authorField = actions[1].form[0]
    assert.equal(authorField.type, 'relation-select')
    assert.equal(authorField.value, author.id)
    assert.equal(authorField.valueLabel, 'Jordan Vaz')
  })

  test('changeAuthor flashes success and updates through the source', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const author = await User.create({
      fullName: 'Sam Rivera',
      email: 's@example.com',
      password: 'x',
    })
    const post = await createPost()

    const response = await client
      .post('/admin/posts/actions/changeAuthor')
      .withInertia()
      .header('Referer', '/admin/posts')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: post.id, authorId: author.id, context: 'table' })

    response.assertStatus(200)
    assert.include(String(response.body().url), '/admin/posts')
    assert.equal((response.inertiaProps as { flash?: { success?: string } }).flash?.success, 'Author updated')

    await post.refresh()
    assert.equal(post.authorId, author.id)
  })

  test('invalid action form input flashes the action error bag and runs nothing', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await createPost()

    const response = await client
      .post('/admin/posts/actions/changeAuthor')
      .withInertia()
      .header('Referer', '/admin/posts')
      .header('X-Inertia-Error-Bag', 'action.changeAuthor')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: post.id, authorId: 'not-a-number' })
      .accept('text/html')

    response.assertStatus(200)
    const errors = (response.inertiaProps as { errors?: Record<string, { authorId?: string }> }).errors
    assert.equal(errors?.['action.changeAuthor']?.authorId, 'The authorId field must be a number')
    await post.refresh()
    assert.isNull(post.authorId)
  })

  test('unknown action name is a 404', async ({ client }) => {
    const admin = await createAdmin()
    const post = await createPost()

    const response = await client
      .post('/admin/posts/actions/nonsense')
      .withCsrfToken()
      .loginAs(admin)
      .json({ recordId: post.id })

    response.assertStatus(404)
  })
})
