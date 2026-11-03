/**
 * Turn a stored file reference into a URL the browser can request.
 *
 * Shared by the form file field (`valuePreviewUrl`) and image table columns
 * so the two cannot drift.
 *
 * - `null`, `''`, non-strings, and temp tokens (`upl_…`) → `null`
 * - `http://`, `https://`, and `/`-absolute values pass through unchanged
 * - any other non-empty string is a storage key: `${prefix}/files/${key}`
 */
export function resolveFileUrl(prefix: string, value: unknown): string | null {
  if (typeof value !== 'string' || value === '' || value.startsWith('upl_')) return null
  if (/^https?:\/\//i.test(value) || value.startsWith('/')) return value
  const base = prefix.endsWith('/') ? prefix.slice(0, -1) : prefix
  return `${base}/files/${value}`
}
