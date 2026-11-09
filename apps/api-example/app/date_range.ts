import { DateTime } from 'luxon'

export interface DateBound {
  operator: '>=' | '<=' | '<'
  value: string
}

/**
 * Half-open day bounds as `yyyy-MM-dd HH:mm:ss` wall time. api-example cannot
 * import dashkit. ApiSource forwards the raw `from` / `until` strings, and
 * this endpoint applies them. `zone` is the process `TZ`, falling back to UTC.
 * dashkit's `dateRangeBounds` returns instants; LucidSource formats those.
 */
export function dateRangeBounds(
  data: { from: string | null; until: string | null },
  options: { time: boolean; zone: string }
): { from?: DateBound; until?: DateBound } {
  const bounds: { from?: DateBound; until?: DateBound } = {}
  if (options.time) {
    const from = exactBound(data.from, options.zone)
    const until = exactBound(data.until, options.zone)
    if (from) bounds.from = { operator: '>=', value: from }
    if (until) bounds.until = { operator: '<=', value: until }
    return bounds
  }
  const from = dayBound(data.from, options.zone, false)
  const until = dayBound(data.until, options.zone, true)
  if (from) bounds.from = { operator: '>=', value: from }
  if (until) bounds.until = { operator: '<', value: until }
  return bounds
}

function exactBound(iso: string | null, zone: string): string | undefined {
  if (!iso) return undefined
  const parsed = DateTime.fromISO(iso, { setZone: true }).setZone(zone)
  if (!parsed.isValid) return undefined
  return sqlDateTime(parsed)
}

function dayBound(iso: string | null, zone: string, nextDay: boolean): string | undefined {
  if (!iso) return undefined
  let parsed = DateTime.fromISO(iso, { zone })
  if (!parsed.isValid) return undefined
  parsed = parsed.startOf('day')
  if (nextDay) parsed = parsed.plus({ days: 1 })
  if (!parsed.isValid) return undefined
  return sqlDateTime(parsed)
}

export function appTimeZone(): string {
  const zone = process.env.TZ
  if (!zone) return 'UTC'
  return DateTime.now().setZone(zone).isValid ? zone : 'UTC'
}

function sqlDateTime(value: DateTime): string {
  return value.toFormat('yyyy-MM-dd HH:mm:ss')
}
