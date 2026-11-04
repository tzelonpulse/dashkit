/*
|--------------------------------------------------------------------------
| Test runner entrypoint
|--------------------------------------------------------------------------
|
| The "test.ts" file is the entrypoint for running tests using Japa.
|
| Either you can run this file directly or use the "test"
| command to run this file and monitor file changes.
|
*/

process.env.NODE_ENV = 'test'

import 'reflect-metadata'
import { Ignitor, prettyPrintError } from '@adonisjs/core'
import { configure, processCLIArgs, run } from '@japa/runner'
import { startProductsStub } from '../tests/helpers/products_stub.js'

/**
 * ProductResource reads API_EXAMPLE_URL when it loads. The stub lives for
 * the run and closes itself; a close error does not fail the suite.
 */
async function openProductsUpstream(): Promise<AsyncDisposable> {
  if (process.env.API_EXAMPLE_URL) {
    return { async [Symbol.asyncDispose]() {} }
  }
  const stub = await startProductsStub()
  process.env.API_EXAMPLE_URL = stub.url
  return stub
}

/**
 * URL to the application root. AdonisJS need it to resolve
 * paths to file and directories for scaffolding commands
 */
const APP_ROOT = new URL('../', import.meta.url)

/**
 * The importer is used to import files in context of the
 * application.
 */
const IMPORTER = (filePath: string) => {
  if (filePath.startsWith('./') || filePath.startsWith('../')) {
    return import(new URL(filePath, APP_ROOT).href)
  }
  return import(filePath)
}

async function main() {
  await using productsUpstream = await openProductsUpstream()
  void productsUpstream

  try {
    await new Ignitor(APP_ROOT, { importer: IMPORTER })
      .tap((app) => {
        app.booting(async () => {
          await import('#start/env')
        })
        app.listen('SIGTERM', () => app.terminate())
        app.listenIf(app.managedByPm2, 'SIGINT', () => app.terminate())
      })
      .testRunner()
      .configure(async (app) => {
        const { runnerHooks, ...config } = await import('../tests/bootstrap.js')

        processCLIArgs(process.argv.splice(2))
        configure({
          ...app.rcFile.tests,
          ...config,
          setup: runnerHooks.setup,
          teardown: runnerHooks.teardown.concat([() => app.terminate()]),
        })
      })
      .run(() => run())
  } catch (error) {
    process.exitCode = 1
    prettyPrintError(error)
  }
}

await main()
