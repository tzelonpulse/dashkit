import { AuthorizationResponse, BasePolicy } from '@adonisjs/bouncer'

/**
 * Default export so Bouncer's lazy importer (`() => import(...)`) can resolve it.
 * `update` allows: a mistaken fallback would write the pivot.
 */
export default class LazyRelationPolicy extends BasePolicy {
  viewAny() {
    return true
  }

  view() {
    return true
  }

  create() {
    return true
  }

  update() {
    return true
  }

  delete() {
    return true
  }

  changeAuthor() {
    return true
  }

  attach() {
    return AuthorizationResponse.deny('No attaching')
  }

  detach() {
    return AuthorizationResponse.deny('No detaching')
  }
}
