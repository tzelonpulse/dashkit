import type Post from '#models/post'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class PostTransformer extends BaseTransformer<Post> {
  toObject() {
    return {
      ...this.pick(this.resource, [
        'id',
        'title',
        'body',
        'status',
        'authorId',
        'coverImage',
        'price',
        'featured',
        'allowComments',
        'visibility',
        'internalRef',
      ]),
      publishedAt: this.resource.publishedAt?.toISO() ?? null,
      blocks: this.resource.blocks ?? [],
      tags: this.resource.tags ?? [],
    }
  }
}
