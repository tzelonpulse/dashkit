import { useSyncExternalStore } from 'react';
import { columnVisibility, columnVisibilityKey, nextStoredColumnChoices, } from '#shared/column_visibility';
const listeners = new Set();
const serverSnapshots = new Map();
const clientSnapshots = new Map();
function columnSignature(columns) {
    return columns
        .map((column) => column.toggleable ? `${column.key}:${column.toggleable.hiddenByDefault ? 1 : 0}` : column.key)
        .join('\n');
}
function readRaw(storageKey) {
    try {
        return window.localStorage.getItem(storageKey);
    }
    catch {
        return null;
    }
}
function serverSnapshot(columns) {
    const signature = columnSignature(columns);
    const cached = serverSnapshots.get(signature);
    if (cached)
        return cached;
    const value = columnVisibility(columns, null);
    serverSnapshots.set(signature, value);
    return value;
}
function clientSnapshot(storageKey, columns) {
    const raw = readRaw(storageKey);
    const signature = columnSignature(columns);
    const cached = clientSnapshots.get(storageKey);
    if (cached && cached.raw === raw && cached.signature === signature)
        return cached.value;
    const value = columnVisibility(columns, raw);
    clientSnapshots.set(storageKey, { raw, signature, value });
    return value;
}
function subscribe(onChange) {
    listeners.add(onChange);
    const onStorage = (event) => {
        if (event.storageArea !== window.localStorage)
            return;
        onChange();
    };
    window.addEventListener('storage', onStorage);
    return () => {
        listeners.delete(onChange);
        window.removeEventListener('storage', onStorage);
    };
}
function publish() {
    for (const listener of listeners)
        listener();
}
/**
 * The one owner of column visibility. The server snapshot is the column
 * defaults, so hydration does not read storage. A later client snapshot
 * applies the stored map.
 */
export function useColumnVisibility(panelPrefix, resourceSlug, columns) {
    const storageKey = columnVisibilityKey(panelPrefix, resourceSlug);
    const visibility = useSyncExternalStore(subscribe, () => clientSnapshot(storageKey, columns), () => serverSnapshot(columns));
    function setVisible(columnKey, visible) {
        const next = nextStoredColumnChoices(readRaw(storageKey), columns, columnKey, visible);
        if (next === null)
            return;
        try {
            window.localStorage.setItem(storageKey, next);
        }
        catch {
            return;
        }
        publish();
    }
    return { visibility, setVisible };
}
