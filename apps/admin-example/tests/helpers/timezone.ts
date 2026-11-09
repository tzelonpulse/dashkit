import db from '@adonisjs/lucid/services/db'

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

/**
 * Postgres `timestamptz` compares a zone-less bound in the session TimeZone.
 * `useTimeZone` only changes the process, which is what the bound string uses.
 * The global transaction rolls this SET back with the test.
 */
export async function syncDatabaseTimeZone(): Promise<void> {
  if (db.connection().dialect.name !== 'postgres') return
  const zone = process.env.TZ ?? 'UTC'
  if (!/^[A-Za-z0-9_/+-]+$/.test(zone)) {
    throw new Error(`refusing to set an unsafe time zone: ${zone}`)
  }
  await db.rawQuery(`SET TIME ZONE '${zone}'`)
}
