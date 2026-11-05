import type { FormSchema } from '../schema/types.ts'
import { fail } from './fail.ts'
import { collectFields } from './fields.ts'

export function assertFormHasField(schema: FormSchema, key: string): void {
  const keys = fieldKeys(schema)
  if (!keys.includes(key)) missingField(key, keys)
}

/** The field exists and its server-computed `visible` is true. */
export function assertFieldVisible(schema: FormSchema, key: string): void {
  const fields = collectFields(schema.layout)
  const field = fields.find((candidate) => candidate.key === key)
  if (!field) missingField(key, fields.map((candidate) => candidate.key))
  if (field.visible !== true) fail(`field "${key}" is not visible`, true, field.visible)
}

function fieldKeys(schema: FormSchema): string[] {
  return collectFields(schema.layout).map((field) => field.key)
}

function missingField(key: string, keys: string[]): never {
  return fail(`form has no field "${key}" (fields: ${keys.join(', ')})`, key, keys)
}
