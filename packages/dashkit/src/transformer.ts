/**
 * Dashkit's internal transformer contract: one function from a source row to
 * the serialized value map the schema consumes.
 */
export type SerializeFn<T> = (record: T) => Record<string, unknown>

/**
 * Any class whose instances expose `toObject()` — notably subclasses of the
 * official `BaseTransformer` from `@adonisjs/core/transformers`. Matched
 * structurally so dashkit never imports the class itself.
 */
export interface TransformerClass<T> {
  new (resource: T, ...rest: any[]): { toObject(): Record<string, unknown> }
}

export type TransformerInput<T> = SerializeFn<T> | TransformerClass<T>

function isTransformerClass<T>(input: TransformerInput<T>): input is TransformerClass<T> {
  return typeof (input as TransformerClass<T>).prototype?.toObject === 'function'
}

export function normalizeTransformer<T>(input: TransformerInput<T>): SerializeFn<T> {
  if (isTransformerClass(input)) {
    return (record) => new input(record).toObject()
  }
  return input
}
