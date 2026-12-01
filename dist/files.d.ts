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
export declare function resolveFileUrl(prefix: string, value: unknown): string | null;
