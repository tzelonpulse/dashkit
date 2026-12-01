/**
 * Client-side validation hints derived from a VineJS validator.
 * Advisory only — the server always re-validates with VineJS on submit.
 */
export interface FieldHints {
    required?: boolean;
    minLength?: number;
    maxLength?: number;
    min?: number;
    max?: number;
    pattern?: string;
}
/**
 * Anything with a `toJSONSchema()` — in practice the return value of
 * `vine.compile()`. Kept structural so dashkit never touches Vine internals.
 */
export interface IntrospectableValidator {
    toJSONSchema(): unknown;
}
export declare function deriveHints(validator: IntrospectableValidator): Record<string, FieldHints>;
/**
 * Hints for a repeater's template fields — read from the array items schema
 * (`vine.array(vine.object({...}))` → properties[key].items). Same
 * introspector, one level deeper (§10.6).
 */
export declare function deriveItemHints(validator: IntrospectableValidator, key: string): Record<string, FieldHints>;
