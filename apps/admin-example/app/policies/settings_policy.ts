import type User from '#models/user'
import { AuthorizationResponse, BasePolicy } from '@adonisjs/bouncer'
import type { AuthorizerResponse } from '@adonisjs/bouncer/types'

/**
 * The example app has no role column. `admin@example.com` is the admin
 * the rest of the suite logs in as. Anyone else is denied.
 */
export default class SettingsPolicy extends BasePolicy {
  // fallow-ignore-next-line unused-class-member -- Bouncer calls access(user) for the "access" ability
  access(user: User): AuthorizerResponse {
    if (user.email === 'admin@example.com') return true
    return AuthorizationResponse.deny('Only admins can open settings')
  }
}
