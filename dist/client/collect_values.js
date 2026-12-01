/** Initial form state: every field's server-serialized value, keyed by field key. */
export function collectValues(schema) {
    const values = {};
    function walk(nodes) {
        for (const node of nodes) {
            if ('children' in node) {
                walk(node.children);
            }
            else {
                values[node.key] = node.value;
            }
        }
    }
    walk(schema.layout);
    return values;
}
