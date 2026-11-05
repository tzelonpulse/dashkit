import type User from '#models/user'
import type Post from '#models/post'
import { AuthorizationResponse, BasePolicy } from '@adonisjs/bouncer'
import type { AuthorizerResponse } from '@adonisjs/bouncer/types'

/**
 * Method names follow dashkit's ability vocabulary (same as Filament's):
 * viewAny / view / create / update / delete + custom action names.
 */
export default class PostPolicy extends BasePolicy {
  viewAny(_user: User): AuthorizerResponse {
    return true
  }

  view(_user: User, _post: Post): AuthorizerResponse {
    return true
  }

  create(_user: User): AuthorizerResponse {
    return true
  }

  update(_user: User, _post: Post): AuthorizerResponse {
    return true
  }

  /** Published posts must be unpublished before deletion */
  delete(_user: User, post: Post): AuthorizerResponse {
    if (post.status === 'draft') return true
    return AuthorizationResponse.deny('Only drafts can be deleted')
  }

  changeAuthor(_user: User, _post: Post): AuthorizerResponse {
    return true
  }
}
