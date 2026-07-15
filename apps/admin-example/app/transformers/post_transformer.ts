import type Post from '#models/post'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class PostTransformer extends BaseTransformer<Post> {
  toObject() {
    return {
      ...this.pick(this.resource, ['id', 'title', 'body', 'status']),
      publishedAt: this.resource.publishedAt?.toISO() ?? null,
    }
  }
}
