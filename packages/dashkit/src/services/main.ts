import app from '@adonisjs/core/services/app'
import type { DashkitRegistry } from '../registry.ts'

let dashkit: DashkitRegistry

/**
 * Resolved once the app has booted — preload files (where resources are
 * registered) always run after providers, so this is safe by construction.
 */
await app.booted(async () => {
  dashkit = await app.container.make('dashkit.registry')
})

export { dashkit as default }
