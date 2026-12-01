import { isSafeWidgetUrl } from "./shared/widget_url.js";
/** Per-widget limit so one hung stat cannot hold the rest of the page. */
const DEFAULT_WIDGET_TIMEOUT_MS = 5000;
const KEY = /^[A-Za-z0-9_-]+$/;
/**
 * One stat. `kind` is the discriminator so `chart()` and `table()` can join
 * the same dashboard list later. The value closure is app code: Lucid and
 * ApiSource are not imported here.
 */
export class StatWidgetDef {
    kind = 'stat';
    label;
    #value;
    #fallbackKey;
    #description;
    #url;
    #key;
    #visible;
    #timeoutMs = DEFAULT_WIDGET_TIMEOUT_MS;
    constructor(label, value) {
        if (label.trim() === '') {
            throw new Error('stat: label is required.');
        }
        const fallback = snakeCase(label);
        if (fallback === '') {
            throw new Error(`stat("${label}"): label does not produce a key. Set .key().`);
        }
        this.label = label;
        this.#value = value;
        this.#fallbackKey = fallback;
    }
    description(text) {
        this.#description = text;
        return this;
    }
    /** Throws unless `url` is `/`-absolute or `http(s)://`. */
    url(url) {
        if (!isSafeWidgetUrl(url)) {
            throw new Error(`stat("${this.label}"): url "${url}" must start with "/" or be an http(s) URL.`);
        }
        this.#url = url;
        return this;
    }
    /** Stable id. Defaults to the snake_case of the label. */
    key(key) {
        if (!KEY.test(key)) {
            throw new Error(`stat("${this.label}"): key "${key}" must contain only letters, numbers, "_" and "-".`);
        }
        this.#key = key;
        return this;
    }
    /** When this returns false, or throws, the value closure does not run. */
    visible(fn) {
        this.#visible = fn;
        return this;
    }
    /** Milliseconds. The default is {@link DEFAULT_WIDGET_TIMEOUT_MS}. */
    timeout(ms) {
        if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) {
            throw new Error(`stat("${this.label}"): timeout must be a positive number of milliseconds.`);
        }
        this.#timeoutMs = ms;
        return this;
    }
    id() {
        return this.#key ?? this.#fallbackKey;
    }
    descriptionText() {
        return this.#description;
    }
    href() {
        return this.#url;
    }
    visibleFn() {
        return this.#visible;
    }
    timeoutMs() {
        return this.#timeoutMs;
    }
    value(ctx) {
        return this.#value(ctx);
    }
}
export function stat(label, value) {
    return new StatWidgetDef(label, value);
}
/** Registration check. The message names both widgets and the shared key. */
export function assertUniqueWidgetKeys(widgets) {
    const seen = new Map();
    for (const widget of widgets) {
        const key = widget.id();
        const previous = seen.get(key);
        if (previous !== undefined) {
            throw new Error(`Dashkit: widgets "${previous}" and "${widget.label}" both use the key "${key}".`);
        }
        seen.set(key, widget.label);
    }
}
function snakeCase(label) {
    return label
        .trim()
        .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
}
