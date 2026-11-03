export const RELATION_EMPTY_TOKEN = '_none'

export interface ListedOption {
  value: unknown
  label: string
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

/**
 * One options request. An aborted signal, including a response that arrives
 * after a newer search started, returns null so the caller keeps the newer list.
 */
export async function loadRelationOptions(
  optionsUrl: string,
  query: string,
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch
): Promise<ListedOption[] | null> {
  try {
    const response = await fetchImpl(`${optionsUrl}?q=${encodeURIComponent(query)}`, {
      headers: { accept: 'application/json' },
      signal,
    })
    if (signal.aborted) return null
    if (!response.ok) return null
    const rows = (await response.json()) as unknown
    if (signal.aborted) return null
    return Array.isArray(rows) ? (rows as ListedOption[]) : []
  } catch (error) {
    if (isAbortError(error) || signal.aborted) return null
    throw error
  }
}

/**
 * Chip and dropdown label. A source with `optionLabels` fills `selectedLabels`.
 * Otherwise use the label from the option the user picked, then the raw id.
 */
export function relationChoiceLabel(
  value: string,
  selectedLabels: Record<string, string>,
  options: Array<{ value: unknown; label: string }> | undefined,
  emptyLabel?: string
): string {
  if (value === RELATION_EMPTY_TOKEN) return emptyLabel ?? 'None'
  if (Object.prototype.hasOwnProperty.call(selectedLabels, value)) return selectedLabels[value]
  const picked = options?.find((option) => String(option.value) === value)
  return picked?.label ?? value
}
