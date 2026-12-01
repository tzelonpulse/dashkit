import { fail } from "./fail.js";
import { collectFields } from "./fields.js";
export function assertFormHasField(schema, key) {
    const keys = fieldKeys(schema);
    if (!keys.includes(key))
        missingField(key, keys);
}
/** The field exists and its server-computed `visible` is true. */
export function assertFieldVisible(schema, key) {
    const fields = collectFields(schema.layout);
    const field = fields.find((candidate) => candidate.key === key);
    if (!field)
        missingField(key, fields.map((candidate) => candidate.key));
    if (field.visible !== true)
        fail(`field "${key}" is not visible`, true, field.visible);
}
function fieldKeys(schema) {
    return collectFields(schema.layout).map((field) => field.key);
}
function missingField(key, keys) {
    return fail(`form has no field "${key}" (fields: ${keys.join(', ')})`, key, keys);
}
