/**
 * Fails a test on console.error / console.warn it did not allow.
 * Browser tests also fail on a page console error or pageerror.
 * `allowConsole` applies only to the test that is running.
 */
let patterns: RegExp[] | undefined

export function allowConsole(pattern: RegExp) {
  if (!patterns) {
    throw new Error('allowConsole() is only valid inside a test')
  }
  patterns.push(pattern)
}

function formatArg(value: unknown): string {
  if (typeof value === 'string') return value
  if (value instanceof Error) return value.message
  return String(value)
}

type PageLike = {
  on(event: 'console', listener: (message: { type(): string; text(): string }) => void): void
  on(event: 'pageerror', listener: (error: Error) => void): void
}

type GuardedTest = {
  context: {
    cleanup: (fn: () => void | Promise<void>) => void
    browserContext?: {
      newPage: (...args: any[]) => Promise<PageLike>
    }
  }
}

const armed = new WeakSet<object>()

export function installConsoleGuard(test: GuardedTest, watchPage: boolean) {
  if (armed.has(test)) return
  armed.add(test)

  const messages: Array<{ level: 'error' | 'warn'; text: string }> = []
  const allowed: RegExp[] = []
  patterns = allowed

  const originalError = console.error
  const originalWarn = console.warn

  function record(level: 'error' | 'warn', text: string) {
    messages.push({ level, text })
  }

  console.error = ((...args: unknown[]) => {
    record('error', args.map(formatArg).join(' '))
    originalError(...(args as []))
  }) as typeof console.error
  console.warn = ((...args: unknown[]) => {
    record('warn', args.map(formatArg).join(' '))
    originalWarn(...(args as []))
  }) as typeof console.warn

  if (watchPage && test.context.browserContext) {
    const browserContext = test.context.browserContext
    const newPage = browserContext.newPage.bind(browserContext)
    browserContext.newPage = (async (...args: never[]) => {
      const page = await newPage(...args)
      page.on('console', (message) => {
        if (message.type() === 'error') record('error', message.text())
      })
      page.on('pageerror', (error) => {
        record('error', error instanceof Error ? error.message : String(error))
      })
      return page
    }) as typeof browserContext.newPage
  }

  test.context.cleanup(() => {
    console.error = originalError
    console.warn = originalWarn
    if (patterns === allowed) patterns = undefined
    const unexpected = messages.filter((message) => !allowed.some((pattern) => pattern.test(message.text)))
    if (unexpected.length === 0) return
    const lines = unexpected.map((message) => `${message.level}: ${message.text}`)
    throw new Error(`Unexpected console output:\n${lines.join('\n')}`)
  })
}
