// Assumes tests run serially. This helper changes global TZ, and Japa runs tests serially today.
export function useTimeZone(zone: string): Disposable {
  const previous = process.env.TZ
  process.env.TZ = zone
  return {
    [Symbol.dispose]() {
      if (previous === undefined) delete process.env.TZ
      else process.env.TZ = previous
    },
  }
}
