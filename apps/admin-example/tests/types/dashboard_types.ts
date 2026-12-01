import { stat } from '@tzelonpulse/dashkit'

/**
 * Typecheck fixture. `pnpm --filter admin-example typecheck` compiles it.
 * A stat value is a number or a string. Anything else is a type error.
 */
function dashboardTypes(): void {
  stat('Drafts', async () => 1).description('Waiting for review').url('/admin/posts').key('drafts')
  stat('Label', async () => '3').timeout(1000).visible(() => true)

  // @ts-expect-error value must be a number or a string
  stat('Rows', async () => ({ total: 1 }))

  // @ts-expect-error visible must return a boolean
  stat('Nope', async () => 1).visible(() => 'no')
}

void dashboardTypes
