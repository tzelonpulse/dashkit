/**
 * A widget href is an absolute path (`/admin/posts`) or an `http(s)` URL.
 * Anything else, including `javascript:` and protocol-relative `//`, is rejected
 * so it can never become an `href`.
 */
export function isSafeWidgetUrl(url) {
    if (url.length === 0 || url !== url.trim() || hasUnsafeChar(url))
        return false;
    if (url.startsWith('/') && !url.startsWith('//'))
        return true;
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    }
    catch {
        return false;
    }
}
function hasUnsafeChar(url) {
    for (const char of url) {
        const code = char.codePointAt(0) ?? 0;
        if (code <= 0x1f || code === 0x7f || char === '\\')
            return true;
    }
    return false;
}
