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

const twoBlocks = [
  { type: 'quote', heading: 'Intro', body: 'Hello' },
  { type: 'image', heading: 'Hero', body: null },
]

test.group('Dashkit repeater', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('edit schema carries the repeater with template hints and a clean array value', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Blocky',
      body: null,
      status: 'draft',
      publishedAt: null,
      blocks: twoBlocks,
    })

    const response = await client.get(`/admin/posts/${post.id}/edit`).withInertia().loginAs(admin)

    const schema = response.inertiaProps.schema as any
    const repeaterNode = schema.layout.find((node: any) => node.type === 'repeater')

    assert.equal(repeaterNode.key, 'blocks')
    assert.deepEqual(repeaterNode.value, twoBlocks)
    assert.deepEqual(repeaterNode.itemLabel, { field: 'heading', fallback: 'Block' })

    const headingTemplate = repeaterNode.template.find((child: any) => child.key === 'heading')
    assert.deepEqual(headingTemplate.validation, { required: true, minLength: 1 })
  })

  test('update persists the nested array through the JSON column, order preserved', async ({
    client,
    assert,
  }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Blocky',
      body: null,
      status: 'draft',
      publishedAt: null,
      blocks: twoBlocks,
    })

    const reordered = [twoBlocks[1], twoBlocks[0], { type: 'text', heading: 'Outro', body: 'Bye' }]

    const response = await client
      .put(`/admin/posts/${post.id}`)
      .withInertia()
      .withCsrfToken()
      .loginAs(admin)
      .json({
        title: 'Blocky',
        body: null,
        status: 'draft',
        publishedAt: null,
        authorId: null,
        blocks: reordered,
      })

    response.assertStatus(200)
    await post.refresh()
    assert.deepEqual(post.blocks, reordered)
  })

  test('row validation errors come back keyed by path', async ({ client }) => {
    const admin = await createAdmin()
    const post = await Post.create({
      title: 'Blocky',
      body: null,
      status: 'draft',
      publishedAt: null,
      blocks: [],
    })

    const response = await client
      .put(`/admin/posts/${post.id}`)
      .withCsrfToken()
      .loginAs(admin)
      .header('accept', 'application/json')
      .json({
        title: 'Blocky',
        status: 'draft',
        publishedAt: null,
        blocks: [{ type: 'quote', heading: '', body: null }],
      })

    response.assertStatus(422)
    response.assertBodyContains({
      errors: [{ field: 'blocks.0.heading' }],
    })
  })
})
