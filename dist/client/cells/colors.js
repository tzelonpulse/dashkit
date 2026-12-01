/**
 * The one map from a column color name to a Badge variant.
 * `gray` uses `secondary` — the variant badge columns render today — and
 * unmapped values use that same variant so existing badges do not change.
 */
export const columnColorBadgeVariant = {
    gray: 'secondary',
    primary: 'default',
    success: 'success',
    warning: 'warning',
    danger: 'destructive',
    info: 'info',
};
export const UNMAPPED_BADGE_VARIANT = 'secondary';
export function isNamedColumnColor(color) {
    return Object.hasOwn(columnColorBadgeVariant, color);
}
const BADGE_TEXT = ['#ffffff', '#1c1917'];
/** Background is the hex. Text is whichever of white and near-black has the higher WCAG contrast. */
export function hexBadgeStyle(hex) {
    return { backgroundColor: hex, color: foregroundForHex(hex) };
}
/** Icon hex is the text color itself. There is no contrast fallback. */
export function hexTextStyle(hex) {
    return { color: hex };
}
function expandHex(hex) {
    return hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex;
}
/** WCAG relative luminance of an sRGB hex. Channels are linearized before the weights. */
function relativeLuminance(hex) {
    const normalized = expandHex(hex);
    const channels = [1, 3, 5].map((start) => {
        const value = Number.parseInt(normalized.slice(start, start + 2), 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
function contrastRatio(background, text) {
    const lighter = Math.max(background, text);
    const darker = Math.min(background, text);
    return (lighter + 0.05) / (darker + 0.05);
}
function foregroundForHex(hex) {
    const background = relativeLuminance(hex);
    let best = BADGE_TEXT[0];
    let bestRatio = -1;
    for (const candidate of BADGE_TEXT) {
        const ratio = contrastRatio(background, relativeLuminance(candidate));
        if (ratio > bestRatio) {
            best = candidate;
            bestRatio = ratio;
        }
    }
    return best;
}
export const columnColorClassName = {
    gray: 'text-muted-foreground',
    primary: 'text-primary',
    success: 'text-success',
    warning: 'text-warning',
    danger: 'text-destructive',
    info: 'text-info',
};
