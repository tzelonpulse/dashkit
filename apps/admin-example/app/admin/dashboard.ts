import Post from '#models/post'
import { ApiSource, stat } from '@tzelonpulse/dashkit'

/**
 * Lucid's query `count()` returns rows. The number is `$extras.total`, and
 * Postgres sends that as a string. A stat accepts either.
 */
async function countPosts(status: 'draft' | 'published'): Promise<number | string> {
  const [row] = await Post.query().where('status', status).count('* as total')
  const total = row?.$extras.total
  if (typeof total === 'number' || typeof total === 'string') return total
  throw new Error(`Post count for ${status} did not return a total`)
}

const draftPostsWidget = stat('Drafts', () => countPosts('draft'))
  .description('Waiting for review')
  .url('/admin/posts?filter[status][]=draft')

const publishedPostsWidget = stat('Published', () => countPosts('published'))
  .description('Live on the site')
  .url('/admin/posts?filter[status][]=published')

const productsWidget = stat('Products', async () => {
  const source = new ApiSource(process.env.API_EXAMPLE_URL ?? 'http://localhost:3335/products')
  const page = await source.list({ page: 1, perPage: 1 })
  return page.total
})
  .description('In the catalog')
  .url('/admin/products')

export const demoWidgets = [draftPostsWidget, publishedPostsWidget, productsWidget]
