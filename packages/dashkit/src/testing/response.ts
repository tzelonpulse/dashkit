import { fail } from './fail.ts'

export interface FlashResponse {
  /** Session bag from the Adonis session client. */
  flashMessages(): object
  body?(): unknown
}

export interface RedirectResponse {
  header(name: string): string | undefined
  redirects(): string[]
  body(): unknown
  request?: {
    request?: {
      get?(name: string): string | undefined
    }
  }
}

/**
 * `success` and `error` are the session keys the layout toasts.
 * A followed Inertia visit consumes the session bag; the same keys are then
 * on the page's shared `props.flash`.
 */
export function assertActionFlash(
  response: FlashResponse,
  expected: { success?: string | RegExp; error?: string | RegExp }
): void {
  if (expected.success === undefined && expected.error === undefined) {
    fail('assertActionFlash needs a success or error expectation', expected, undefined)
  }
  const bag = flashed(response)
  const mismatches: string[] = []
  if (expected.success !== undefined && !matches(expected.success, bag.success)) {
    mismatches.push(`success ${showPattern(expected.success)}`)
  }
  if (expected.error !== undefined && !matches(expected.error, bag.error)) {
    mismatches.push(`error ${showPattern(expected.error)}`)
  }
  if (mismatches.length > 0) {
    fail(`expected flash ${mismatches.join(' and ')} (${describeFlash(bag)})`, expected, bag)
  }
}

/**
 * A path matches the redirect location. `{ back: true }` matches the
 * request `Referer` (path and query). A path with no `?` ignores the query.
 */
export function assertActionRedirect(
  response: RedirectResponse,
  expected: string | { back: true }
): void {
  const actual = locationOf(response)
  if (typeof expected === 'string') {
    assertRedirectPath(actual, expected)
    return
  }
  assertRedirectBack(response, actual)
}

function assertRedirectPath(actual: string | undefined, expected: string): void {
  if (actual !== undefined && samePlace(actual, expected, expected.includes('?'))) return
  fail(
    `expected redirect ${expected}, location was ${actual ?? '(none)'}`,
    expected,
    actual ?? null
  )
}

function assertRedirectBack(response: RedirectResponse, actual: string | undefined): void {
  const referer = refererOf(response)
  if (!referer) {
    fail(
      'assertActionRedirect({ back: true }) needs the request Referer',
      { back: true },
      actual ?? null
    )
  }
  if (actual !== undefined && samePlace(actual, referer, true)) return
  fail(
    `expected redirect back to ${referer}, location was ${actual ?? '(none)'}`,
    referer,
    actual ?? null
  )
}

function flashed(response: FlashResponse): Record<string, unknown> {
  const bag = recordOf(response.flashMessages())
  const page = pageFlash(response.body?.())
  if (bag.success === undefined && page.success !== undefined) bag.success = page.success
  if (bag.error === undefined && page.error !== undefined) bag.error = page.error
  return bag
}

function pageFlash(body: unknown): { success?: unknown; error?: unknown } {
  const page = asRecord(body)
  const props = asRecord(page?.props)
  const flash = asRecord(props?.flash)
  if (!flash) return {}
  return { success: flash.success, error: flash.error }
}

function recordOf(value: object): Record<string, unknown> {
  const bag: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value)) bag[key] = entry
  return bag
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  return recordOf(value)
}

function matches(expected: string | RegExp, actual: unknown): boolean {
  if (typeof actual !== 'string') return false
  return expected instanceof RegExp ? expected.test(actual) : actual === expected
}

function showPattern(expected: string | RegExp): string {
  return expected instanceof RegExp ? String(expected) : JSON.stringify(expected)
}

function describeFlash(bag: Record<string, unknown>): string {
  const keys = Object.keys(bag)
  if (keys.length === 0) return 'flashed: (none)'
  return `flashed: ${keys.map((key) => `${key}=${JSON.stringify(bag[key])}`).join(', ')}`
}

function locationOf(response: RedirectResponse): string | undefined {
  const followed = response.redirects()
  const last = followed[followed.length - 1]
  if (last) return last
  const header = response.header('location') || response.header('x-inertia-location')
  if (header) return header
  const url = asRecord(response.body())?.url
  return typeof url === 'string' ? url : undefined
}

function refererOf(response: RedirectResponse): string | undefined {
  const request = response.request?.request
  const value = request?.get?.('referer') || request?.get?.('Referer')
  return value || undefined
}

function samePlace(actual: string, expected: string, query: boolean): boolean {
  const left = place(actual)
  const right = place(expected)
  if (left.pathname !== right.pathname) return false
  if (!query) return true
  return left.search === right.search
}

function place(value: string): { pathname: string; search: string } {
  const absolute =
    value.startsWith('http://') || value.startsWith('https://')
      ? value
      : `http://dashkit.local${value.startsWith('/') ? value : `/${value}`}`
  const url = new URL(absolute)
  return { pathname: url.pathname, search: url.search }
}
