import { BaseSeeder } from '@adonisjs/lucid/seeders'
import { DateTime } from 'luxon'
import Comment from '#models/comment'
import Post from '#models/post'
import User from '#models/user'

export default class extends BaseSeeder {
  async run() {
    await User.updateOrCreate(
      { email: 'admin@example.com' },
      { fullName: 'Admin', password: 'password' }
    )
    await User.updateOrCreate(
      { email: 'jordan@example.com' },
      { fullName: 'Jordan Vaz', password: 'password' }
    )
    await User.updateOrCreate(
      { email: 'sam@example.com' },
      { fullName: 'Sam Rivera', password: 'password' }
    )

    const posts = await Post.updateOrCreateMany('title', [
      {
        title: 'Hello dashkit',
        body: 'The first schema-driven post.',
        status: 'draft',
        publishedAt: null,
      },
      {
        title: 'Second post',
        body: 'Already published.',
        status: 'published',
        publishedAt: DateTime.now().minus({ days: 1 }),
      },
    ])

    await Comment.updateOrCreateMany('body', [
      {
        authorName: 'Jordan Vaz',
        body: 'Great first post!',
        status: 'approved',
        postId: posts[0].id,
      },
      {
        authorName: 'Sam Rivera',
        body: 'Looking forward to more.',
        status: 'pending',
        postId: posts[1].id,
      },
    ])
  }
}
