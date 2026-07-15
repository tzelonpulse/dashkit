/**
 * Client-side validation hints derived from a VineJS validator.
 * Advisory only — the server always re-validates with VineJS on submit.
 */
export interface FieldHints {
  required?: boolean
  minLength?: number
  maxLength?: number
  min?: number
  max?: number
  pattern?: string
}

interface JsonSchemaProperty {
  minLength?: number
  maxLength?: number
  minimum?: number
  maximum?: number
  pattern?: string
}

interface JsonSchemaObject {
  properties?: Record<string, JsonSchemaProperty>
  required?: string[]
}

/**
 * Anything with a `toJSONSchema()` — in practice the return value of
 * `vine.compile()`. Kept structural so dashkit never touches Vine internals.
 */
export interface IntrospectableValidator {
  toJSONSchema(): unknown
}

function hintsFromObjectSchema(schema: JsonSchemaObject): Record<string, FieldHints> {
  const required = new Set(schema.required ?? [])
  const hints: Record<string, FieldHints> = {}

  for (const [key, property] of Object.entries(schema.properties ?? {})) {
    const fieldHints: FieldHints = {}

    if (required.has(key)) fieldHints.required = true
    if (property.minLength !== undefined) fieldHints.minLength = property.minLength
    if (property.maxLength !== undefined) fieldHints.maxLength = property.maxLength
    if (property.minimum !== undefined) fieldHints.min = property.minimum
    if (property.maximum !== undefined) fieldHints.max = property.maximum
    if (property.pattern !== undefined) fieldHints.pattern = property.pattern

    if (Object.keys(fieldHints).length > 0) {
      hints[key] = fieldHints
    }
  }

  return hints
}

export function deriveHints(validator: IntrospectableValidator): Record<string, FieldHints> {
  return hintsFromObjectSchema(validator.toJSONSchema() as JsonSchemaObject)
}

/**
 * Hints for a repeater's template fields — read from the array items schema
 * (`vine.array(vine.object({...}))` → properties[key].items). Same
 * introspector, one level deeper (§10.6).
 */
export function deriveItemHints(
  validator: IntrospectableValidator,
  key: string
): Record<string, FieldHints> {
  const schema = validator.toJSONSchema() as JsonSchemaObject
  const items = (schema.properties?.[key] as { items?: JsonSchemaObject } | undefined)?.items
  if (!items) return {}
  return hintsFromObjectSchema(items)
}
