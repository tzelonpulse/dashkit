/**
 * One reader for a raw `perPage` (query string or a direct `buildTable` call).
 * Handlers pass the value through. Sources still receive a number on `ListParams`.
 *
 * A string must be digits only (`/^\d+$/`). Leading zeros are accepted
 * (`010` is 10). A space (` 10`) is rejected. An integer number is
 * accepted so existing callers that pass `perPage: 10` keep working.
 * Anything else (`-5`, `2.5`, `1e3`, `''`, arrays, objects) is invalid.
 */

export const MAX_PER_PAGE = 100
const DEFAULT_PER_PAGE = 15

export interface PerPageConfig {
  /** Declared choices, strictly ascending. Absent on the legacy path. */
  options?: readonly number[]
  /**
   * Fallback when the raw value is missing or rejected. When options are
   * declared this is the first option, or the explicit `defaultPerPage`.
   */
  defaultPerPage?: number
}

function digits(raw: unknown): number | null {
  if (typeof raw === 'number') {
    if (!Number.isInteger(raw) || raw < 0) return null
    return raw
  }
  if (typeof raw === 'string' && /^\d+$/.test(raw)) return Number(raw)
  return null
}

export function resolvePerPage(raw: unknown, config?: PerPageConfig): number {
  const fallback = config?.defaultPerPage ?? DEFAULT_PER_PAGE
  const parsed = digits(raw)
  const options = config?.options
  if (options && options.length > 0) {
    if (parsed !== null && options.includes(parsed)) return parsed
    return fallback
  }
  if (parsed !== null && parsed >= 1) return Math.min(MAX_PER_PAGE, parsed)
  return fallback
}
