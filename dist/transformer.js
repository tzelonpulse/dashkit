function isTransformerClass(input) {
    return typeof input.prototype?.toObject === 'function';
}
export function normalizeTransformer(input) {
    if (isTransformerClass(input)) {
        return (record) => new input(record).toObject();
    }
    return input;
}
