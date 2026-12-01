/**
 * What an icon cell draws. A value with no map entry is text. A mapped name
 * is an icon; `.icon()` already rejected names Lucide does not have.
 */
export declare function iconCellContent<Name extends string>(value: unknown, map: Record<string, Name>): {
    kind: 'empty';
} | {
    kind: 'text';
    text: string;
} | {
    kind: 'icon';
    name: Name;
};
