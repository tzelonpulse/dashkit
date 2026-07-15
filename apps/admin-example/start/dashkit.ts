/*
|--------------------------------------------------------------------------
| Dashkit resources
|--------------------------------------------------------------------------
|
| Register admin resources with dashkit. This preload runs after all
| providers have booted, mirroring how start/events.ts registers listeners.
|
*/

import CommentResource from '#admin/resources/comment_resource'
import PostResource from '#admin/resources/post_resource'
import ProductResource from '#admin/resources/product_resource'
import dashkit from 'dashkit/services/main'

dashkit.register([PostResource, CommentResource, ProductResource])
