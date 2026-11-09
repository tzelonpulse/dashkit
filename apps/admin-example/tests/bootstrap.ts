import { assert } from '@japa/assert'
import app from '@adonisjs/core/services/app'
import type { Config } from '@japa/runner/types'
import { pluginAdonisJS } from '@japa/plugin-adonisjs'
import { dbAssertions } from '@adonisjs/lucid/plugins/db'
import testUtils from '@adonisjs/core/services/test_utils'
import { apiClient } from '@japa/api-client'
import { browserClient } from '@japa/browser-client'
import { authApiClient } from '@adonisjs/auth/plugins/api_client'
import { authBrowserClient } from '@adonisjs/auth/plugins/browser_client'
import { inertiaApiClient } from '@adonisjs/inertia/plugins/api_client'
import { sessionApiClient } from '@adonisjs/session/plugins/api_client'
import { sessionBrowserClient } from '@adonisjs/session/plugins/browser_client'
import { shieldApiClient } from '@adonisjs/shield/plugins/api_client'
import { generateTuyauRegistry } from '../app/tuyau/generate_registry.js'
import { installConsoleGuard } from './helpers/console_guard.js'
import { assertProductsUpstream } from './helpers/products_stub.js'

/**
 * This file is imported by the "bin/test.ts" entrypoint file
 */

/**
 * Configure Japa plugins in the plugins array.
 * Learn more - https://japa.dev/docs/runner-config#plugins-optional
 */
export const plugins: Config['plugins'] = [
  assert(),
  pluginAdonisJS(app),
  dbAssertions(app),
  apiClient(),
  browserClient({ runInSuites: ['browser'] }),
  sessionApiClient(app),
  sessionBrowserClient(app),
  authApiClient(app),
  authBrowserClient(app),
  shieldApiClient(),
  inertiaApiClient(app),
]

/**
 * Configure lifecycle function to run before and after all the
 * tests.
 *
 * The setup functions are executed before all the tests
 * The teardown functions are executed after all the tests
 */
export const runnerHooks: Required<Pick<Config, 'setup' | 'teardown'>> = {
  setup: [
    async () => {
      // Vite (browser tests and the HTTP server) imports @generated/registry.
      await generateTuyauRegistry(app)
      await assertProductsUpstream(process.env.API_EXAMPLE_URL)
      // A global transaction is one pg client. list() and aggregate() (and
      // dashboard stats) overlap on it. pg 8 still queues that second query
      // and warns that pg 9 will not. SQLite does not emit this warning.
      if (process.env.DB_CONNECTION === 'pg') {
        const emitWarning = process.emitWarning.bind(process)
        process.emitWarning = ((warning, ...args) => {
          const message = typeof warning === 'string' ? warning : warning.message
          if (message.includes('already executing a query')) return
          return emitWarning(warning, ...(args as []))
        }) as typeof process.emitWarning
      }
    },
  ],
  teardown: [],
}

/**
 * Configure suites by tapping into the test suite instance.
 * Learn more - https://japa.dev/docs/test-suites#lifecycle-hooks
 */
export const configureSuite: Config['configureSuite'] = (suite) => {
  const watchPage = suite.name === 'browser'
  suite.onGroup((group) => {
    group.tap((test) => {
      test.setup(() => installConsoleGuard(test, watchPage))
    })
  })
  suite.onTest((test) => {
    test.setup(() => installConsoleGuard(test, watchPage))
  })
  if (['browser', 'functional', 'e2e'].includes(suite.name)) {
    return suite.setup(() => testUtils.httpServer().start())
  }
}
