/**
 * Column visibility is a `{ [columnKey]: boolean }` map of show/hide, not a
 * list of hidden keys. A missing key uses the column's current default, so
 * a column that later gets `hiddenByDefault` stays hidden until the user
 * chooses it. `true` shows the column.
 */
export interface VisibilityColumn {
  key: string
  toggleable?: { hiddenByDefault: boolean }
}

export function columnVisibilityKey(panelPrefix: string, resourceSlug: string): string {
  return `dashkit:${panelPrefix}:${resourceSlug}:columns`
}

/**
 * Resolved visibility for the toggleable columns. Non-toggleable columns are
 * absent: the caller shows them. `null` raw is the default. Unparseable JSON
 * or a value that is not a boolean map also returns the defaults.
 */
export function columnVisibility(
  columns: readonly VisibilityColumn[],
  raw: string | null
): Record<string, boolean> {
  const choices = storedChoices(raw, columns)
  const visibility: Record<string, boolean> = {}
  for (const column of columns) {
    if (!column.toggleable) continue
    const choice = choices === null ? undefined : choices[column.key]
    visibility[column.key] = choice ?? !column.toggleable.hiddenByDefault
  }
  return visibility
}

/**
 * The JSON to store after the user sets one column. `null` when that column
 * is not toggleable, so the caller leaves storage alone. A corrupt value is
 * replaced by the new choice instead of being merged.
 */
export function nextStoredColumnChoices(
  raw: string | null,
  columns: readonly VisibilityColumn[],
  columnKey: string,
  visible: boolean
): string | null {
  if (!columns.some((column) => column.key === columnKey && column.toggleable)) return null
  const existing = storedChoices(raw, columns) ?? {}
  return JSON.stringify({ ...existing, [columnKey]: visible })
}

/** `{}` when nothing is stored. `null` when the value cannot be used. */
function storedChoices(
  raw: string | null,
  columns: readonly VisibilityColumn[]
): Record<string, boolean> | null {
  if (raw === null) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isBooleanRecord(parsed)) return null
  const toggleable = new Set(columns.flatMap((column) => (column.toggleable ? [column.key] : [])))
  const choices: Record<string, boolean> = {}
  for (const [key, value] of Object.entries(parsed)) {
    if (toggleable.has(key)) choices[key] = value
  }
  return choices
}

function isBooleanRecord(value: unknown): value is Record<string, boolean> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  return Object.values(value).every((item) => typeof item === 'boolean')
}
