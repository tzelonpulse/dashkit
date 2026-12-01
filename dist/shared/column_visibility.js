export function columnVisibilityKey(panelPrefix, resourceSlug) {
    return `dashkit:${panelPrefix}:${resourceSlug}:columns`;
}
/**
 * Resolved visibility for the toggleable columns. Non-toggleable columns are
 * absent: the caller shows them. `null` raw is the default. Unparseable JSON
 * or a value that is not a boolean map also returns the defaults.
 */
export function columnVisibility(columns, raw) {
    const choices = storedChoices(raw, columns);
    const visibility = {};
    for (const column of columns) {
        if (!column.toggleable)
            continue;
        const choice = choices === null ? undefined : choices[column.key];
        visibility[column.key] = choice ?? !column.toggleable.hiddenByDefault;
    }
    return visibility;
}
/**
 * The JSON to store after the user sets one column. `null` when that column
 * is not toggleable, so the caller leaves storage alone. A corrupt value is
 * replaced by the new choice instead of being merged.
 */
export function nextStoredColumnChoices(raw, columns, columnKey, visible) {
    if (!columns.some((column) => column.key === columnKey && column.toggleable))
        return null;
    const existing = storedChoices(raw, columns) ?? {};
    return JSON.stringify({ ...existing, [columnKey]: visible });
}
/** `{}` when nothing is stored. `null` when the value cannot be used. */
function storedChoices(raw, columns) {
    if (raw === null)
        return {};
    let parsed;
    try {
        parsed = JSON.parse(raw);
    }
    catch {
        return null;
    }
    if (!isBooleanRecord(parsed))
        return null;
    const toggleable = new Set(columns.flatMap((column) => (column.toggleable ? [column.key] : [])));
    const choices = {};
    for (const [key, value] of Object.entries(parsed)) {
        if (toggleable.has(key))
            choices[key] = value;
    }
    return choices;
}
function isBooleanRecord(value) {
    if (value === null || typeof value !== 'object' || Array.isArray(value))
        return false;
    return Object.values(value).every((item) => typeof item === 'boolean');
}
