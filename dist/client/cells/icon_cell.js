/**
 * What an icon cell draws. A value with no map entry is text. A mapped name
 * is an icon; `.icon()` already rejected names Lucide does not have.
 */
export function iconCellContent(value, map) {
    if (value === null || value === undefined)
        return { kind: 'empty' };
    const name = map[String(value)];
    if (!name)
        return { kind: 'text', text: String(value) };
    return { kind: 'icon', name };
}
