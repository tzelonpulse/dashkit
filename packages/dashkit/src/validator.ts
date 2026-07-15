import vine from '@vinejs/vine'
import type { IntrospectableValidator } from './schema/hints.ts'

/**
 * Resource authors can hand dashkit either a pre-compiled validator
 * (`vine.compile(vine.object({...}))`) or the raw schema (`vine.object({...})`).
 * Compilation is required by request.validateUsing() and is a one-time
 * performance step — so when given a raw schema, dashkit compiles it once
 * here, at definition time.
 */
export function normalizeValidator(input: IntrospectableValidator): IntrospectableValidator {
  if (typeof (input as { validate?: unknown }).validate === 'function') {
    return input
  }
  return vine.compile(input as Parameters<typeof vine.compile>[0]) as IntrospectableValidator
}
