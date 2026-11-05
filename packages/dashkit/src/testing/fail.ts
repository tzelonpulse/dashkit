import { AssertionError } from 'node:assert'

/** Japa prints `expected` and `actual`. No `@japa/*` dependency. */
export function fail(message: string, expected: unknown, actual: unknown): never {
  throw new AssertionError({ message, expected, actual })
}
