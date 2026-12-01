import vine from '@vinejs/vine';
/**
 * Resource authors can hand dashkit either a pre-compiled validator
 * (`vine.compile(vine.object({...}))`) or the raw schema (`vine.object({...})`).
 * Compilation is required by request.validateUsing() and is a one-time
 * performance step — so when given a raw schema, dashkit compiles it once
 * here, at definition time.
 */
export function normalizeValidator(input) {
    if (typeof input.validate === 'function') {
        return input;
    }
    return vine.compile(input);
}
