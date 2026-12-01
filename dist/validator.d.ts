import type { IntrospectableValidator } from './schema/hints.ts';
/**
 * Resource authors can hand dashkit either a pre-compiled validator
 * (`vine.compile(vine.object({...}))`) or the raw schema (`vine.object({...})`).
 * Compilation is required by request.validateUsing() and is a one-time
 * performance step — so when given a raw schema, dashkit compiles it once
 * here, at definition time.
 */
export declare function normalizeValidator(input: IntrospectableValidator): IntrospectableValidator;
