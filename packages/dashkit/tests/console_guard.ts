/**
 * Fails a test on console.error / console.warn it did not allow.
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

type GuardedTest = {
  context: {
    cleanup: (fn: () => void | Promise<void>) => void
  }
}

const armed = new WeakSet<object>()

export function installConsoleGuard(test: GuardedTest) {
  if (armed.has(test)) return
  armed.add(test)

  const messages: Array<{ level: 'error' | 'warn'; text: string }> = []
  const allowed: RegExp[] = []
  patterns = allowed

  const originalError = console.error
  const originalWarn = console.warn

  function record(level: 'error' | 'warn', args: unknown[]) {
    messages.push({ level, text: args.map(formatArg).join(' ') })
  }

  console.error = ((...args: unknown[]) => {
    record('error', args)
    originalError(...(args as []))
  }) as typeof console.error
  console.warn = ((...args: unknown[]) => {
    record('warn', args)
    originalWarn(...(args as []))
  }) as typeof console.warn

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
