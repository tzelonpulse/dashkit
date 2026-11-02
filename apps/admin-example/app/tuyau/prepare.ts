import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { IndexGenerator } from '@adonisjs/assembler/index_generator'
import { indexEntities } from '@adonisjs/core'
import { indexPages } from '@adonisjs/inertia'
import { indexPolicies } from '@adonisjs/bouncer'
import type { ApplicationService } from '@adonisjs/core/types'

/**
 * `node ace build` and a fresh `node ace tuyau:generate` boot the app before
 * any .env exists. Env validation only needs these to be non-empty; a real
 * APP_KEY is still required to run the app or the test suite.
 */
export function ensureRegistryEnv() {
  const defaults: Record<string, string> = {
    NODE_ENV: 'development',
    PORT: '3333',
    HOST: 'localhost',
    LOG_LEVEL: 'info',
    APP_URL: 'http://localhost:3333',
    SESSION_DRIVER: 'cookie',
    TZ: 'UTC',
  }
  for (const [key, value] of Object.entries(defaults)) {
    if (!process.env[key]) process.env[key] = value
  }
  if (!process.env.APP_KEY) {
    process.env.APP_KEY = randomBytes(32).toString('base64')
  }
}

/**
 * Routes import `#generated/controllers`, which the dev server / test / build
 * assembler writes. A standalone ace command does not, so create the same
 * indexes before booting.
 */
export async function ensureServerIndexes(appRoot: URL) {
  const generator = new IndexGenerator(fileURLToPath(appRoot), silentLogger())
  const parent = undefined as never
  const hooks = undefined as never
  indexEntities({
    transformers: { enabled: true, withSharedProps: true },
  }).run(parent, hooks, generator)
  indexPages({ framework: 'react' }).run(parent, hooks, generator)
  indexPolicies().run(parent, hooks, generator)
  await generator.generate()
}

export async function bootForRegistry(app: ApplicationService) {
  ensureRegistryEnv()
  await ensureServerIndexes(app.appRoot)
  if (!app.isReady) {
    await app.boot()
    await app.start(() => {})
  }
}

function silentLogger() {
  const logger = new Proxy(
    {},
    {
      get: () => () => logger,
    }
  )
  return logger as never
}
