import { AssertionError } from 'node:assert';
/** Japa prints `expected` and `actual`. No `@japa/*` dependency. */
export function fail(message, expected, actual) {
    throw new AssertionError({ message, expected, actual });
}
