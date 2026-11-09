export type JsonValue =
  | null
  | string
  | number
  | boolean
  | JsonValue[]
  | { [key: string]: JsonValue }

export type JsonObject = { [key: string]: JsonValue }

function fail(where: string, reason: string): never {
  throw new Error(`${where} must be plain JSON (${reason}).`)
}

function rejectNonJson(value: unknown, where: string): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) fail(where, 'non-finite numbers are not allowed')
    return true
  }
  if (value === undefined) fail(where, 'undefined is not allowed')
  if (typeof value === 'function') fail(where, 'functions are not allowed')
  if (typeof value === 'bigint' || typeof value === 'symbol' || typeof value !== 'object') {
    fail(where, 'functions, class instances, undefined, and Date are not allowed')
  }
  return false
}

function walkObject(value: object, where: string, seen: WeakSet<object>): void {
  const prototype = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null) {
    fail(where, 'class instances are not allowed')
  }
  for (const key of Object.keys(value)) {
    walk((value as Record<string, unknown>)[key], where, seen)
  }
}

function walk(value: unknown, where: string, seen: WeakSet<object>): void {
  if (rejectNonJson(value, where)) return
  if (typeof value !== 'object' || value === null) return
  if (seen.has(value)) fail(where, 'circular values are not allowed')
  seen.add(value)
  if (value instanceof Date) fail(where, 'Date values are not allowed')
  if (Array.isArray(value)) {
    for (const item of value) walk(item, where, seen)
    return
  }
  walkObject(value, where, seen)
}

/** Props and `.state()` results. The thrown error names `where`, which includes the field or column key. */
function assertPlainJson(value: unknown, where: string): asserts value is JsonValue {
  walk(value, where, new WeakSet())
}

/** Column and field props are one object, never a list or a scalar. */
export function assertJsonObject(value: unknown, where: string): asserts value is JsonObject {
  assertPlainJson(value, where)
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${where} props must be a plain JSON object.`)
  }
}

function isPromise(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { then?: unknown }).then === 'function'
  )
}

/**
 * `.state()` runs while the page is built, on the rows already loaded.
 * Async work would be a hidden query, so it is rejected at definition time
 * and again if the call returns a promise.
 */
export function syncJsonFunction(
  fn: (row: any) => unknown,
  where: string
): (row: any) => JsonValue {
  if (typeof fn !== 'function') {
    throw new Error(`${where} must be a synchronous function that returns plain JSON.`)
  }
  if (fn.constructor?.name === 'AsyncFunction') {
    throw new Error(`${where} must be synchronous and return plain JSON.`)
  }
  return (row: any) => {
    const value = fn(row)
    if (isPromise(value)) {
      throw new Error(`${where} must be synchronous and return plain JSON.`)
    }
    assertPlainJson(value, where)
    return value
  }
}
