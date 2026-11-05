import { test } from '@japa/runner'
import { resourceLabels } from '../src/schema/resource_labels.ts'

test.group('resourceLabels', () => {
  test('plural is the humanized name and singular strips a trailing s', ({ assert }) => {
    assert.deepEqual(resourceLabels({ name: 'posts' }), { singular: 'Post', plural: 'posts' })
    assert.deepEqual(resourceLabels({ name: 'blog_posts' }), {
      singular: 'Blog post',
      plural: 'blog posts',
    })
  })

  test('a nav label replaces the resource name, then the same strip rule runs', ({ assert }) => {
    assert.deepEqual(resourceLabels({ name: 'stories', nav: { label: 'Articles' } }), {
      singular: 'Article',
      plural: 'articles',
    })
  })

  test('a plural that does not end in s is capitalized as-is', ({ assert }) => {
    assert.deepEqual(resourceLabels({ name: 'staff', nav: { label: 'Staff' } }), {
      singular: 'Staff',
      plural: 'staff',
    })
  })
})
