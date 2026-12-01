/**
 * A widget href is an absolute path (`/admin/posts`) or an `http(s)` URL.
 * Anything else, including `javascript:` and protocol-relative `//`, is rejected
 * so it can never become an `href`.
 */
export declare function isSafeWidgetUrl(url: string): boolean;
