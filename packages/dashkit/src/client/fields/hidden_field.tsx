import type { FieldProps } from '../types.js'

/**
 * Renders nothing — the value is already in form state via collectValues
 * and submits with the rest of the payload.
 */
export function HiddenField(_props: FieldProps) {
  return null
}
