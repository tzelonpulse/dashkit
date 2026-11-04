import { assert } from '@japa/assert'
import { configure, processCLIArgs, run } from '@japa/runner'
import { installConsoleGuard } from '../tests/console_guard.ts'

const args = process.argv.slice(2)
if (args[0] === '--') args.shift()
processCLIArgs(args)

configure({
  files: ['tests/**/*.spec.ts'],
  plugins: [assert()],
  configureSuite: (suite) => {
    suite.onGroup((group) => {
      group.tap((test) => {
        test.setup(() => installConsoleGuard(test))
      })
    })
    suite.onTest((test) => {
      test.setup(() => installConsoleGuard(test))
    })
  },
})

void run()
