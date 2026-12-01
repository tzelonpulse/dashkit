function hintsFromObjectSchema(schema) {
    const required = new Set(schema.required ?? []);
    const hints = {};
    for (const [key, property] of Object.entries(schema.properties ?? {})) {
        const fieldHints = {};
        if (required.has(key))
            fieldHints.required = true;
        if (property.minLength !== undefined)
            fieldHints.minLength = property.minLength;
        if (property.maxLength !== undefined)
            fieldHints.maxLength = property.maxLength;
        if (property.minimum !== undefined)
            fieldHints.min = property.minimum;
        if (property.maximum !== undefined)
            fieldHints.max = property.maximum;
        if (property.pattern !== undefined)
            fieldHints.pattern = property.pattern;
        if (Object.keys(fieldHints).length > 0) {
            hints[key] = fieldHints;
        }
    }
    return hints;
}
export function deriveHints(validator) {
    return hintsFromObjectSchema(validator.toJSONSchema());
}
/**
 * Hints for a repeater's template fields — read from the array items schema
 * (`vine.array(vine.object({...}))` → properties[key].items). Same
 * introspector, one level deeper (§10.6).
 */
export function deriveItemHints(validator, key) {
    const schema = validator.toJSONSchema();
    const items = schema.properties?.[key]?.items;
    if (!items)
        return {};
    return hintsFromObjectSchema(items);
}
