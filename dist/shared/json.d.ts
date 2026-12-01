export type JsonValue = null | string | number | boolean | JsonValue[] | {
    [key: string]: JsonValue;
};
export type JsonObject = {
    [key: string]: JsonValue;
};
/** Column and field props are one object, never a list or a scalar. */
export declare function assertJsonObject(value: unknown, where: string): asserts value is JsonObject;
/**
 * `.state()` runs while the page is built, on the rows already loaded.
 * Async work would be a hidden query, so it is rejected at definition time
 * and again if the call returns a promise.
 */
export declare function syncJsonFunction(fn: (row: any) => unknown, where: string): (row: any) => JsonValue;
