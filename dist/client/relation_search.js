import { useEffect, useReducer, useRef } from 'react';
export const RELATION_EMPTY_TOKEN = '_none';
/** Same cap as `RELATION_OPTIONS_LIMIT`. A full page means the list is capped. */
const RELATION_OPTIONS_CAP = 20;
function isAbortError(error) {
    return error instanceof Error && error.name === 'AbortError';
}
/**
 * One options request. Aborted searches return `{ kind: 'aborted' }` so a
 * late response cannot replace a newer list. Any other failure, including
 * a non-OK HTTP status, is `{ kind: 'error' }`.
 */
export async function loadRelationOptions(optionsUrl, query, signal, fetchImpl = fetch) {
    try {
        const response = await fetchImpl(`${optionsUrl}?q=${encodeURIComponent(query)}`, {
            headers: { accept: 'application/json' },
            signal,
        });
        if (signal.aborted)
            return { kind: 'aborted' };
        if (!response.ok)
            return { kind: 'error' };
        const rows = (await response.json());
        if (signal.aborted)
            return { kind: 'aborted' };
        if (!Array.isArray(rows))
            return { kind: 'error' };
        return { kind: 'ok', rows: rows };
    }
    catch (error) {
        if (isAbortError(error) || signal.aborted)
            return { kind: 'aborted' };
        return { kind: 'error' };
    }
}
export function relationOptionsReducer(state, action) {
    switch (action.type) {
        case 'open':
            return { ...state, open: true };
        case 'close':
            return { ...state, open: false, query: '' };
        case 'query':
            return { ...state, query: action.query };
        case 'loading':
            return { ...state, status: 'loading' };
        case 'show-preloaded':
            return { ...state, status: 'loaded', options: action.options, capped: action.capped };
        case 'result':
            if (action.result.kind === 'aborted')
                return state;
            if (action.result.kind === 'error') {
                return { ...state, status: 'error', options: [], capped: false };
            }
            return {
                ...state,
                status: 'loaded',
                options: action.result.rows,
                capped: action.result.rows.length >= RELATION_OPTIONS_CAP,
            };
        default: {
            const exhaustive = action;
            return exhaustive;
        }
    }
}
/**
 * Opening a preloaded list with an empty query must not hit the network.
 * Every other open or query does.
 */
export function shouldFetchRelationOptions(hasPreloaded, query) {
    return !(hasPreloaded && query === '');
}
export function initialRelationOptionsState(preloaded) {
    const options = preloaded ?? [];
    return {
        open: false,
        query: '',
        status: preloaded ? 'loaded' : 'idle',
        options,
        capped: options.length >= RELATION_OPTIONS_CAP,
    };
}
/**
 * Relation options for a filter or a form field. `onOpenChange` and
 * `onQueryChange` start the request. The effect only aborts that request
 * when the component unmounts.
 */
export function useRelationOptions(url, { debounceMs, preloaded }) {
    const [state, dispatch] = useReducer(relationOptionsReducer, preloaded, initialRelationOptionsState);
    const timerRef = useRef(null);
    const controllerRef = useRef(null);
    const hasPreloaded = preloaded !== undefined;
    function cancelPending() {
        if (timerRef.current !== null) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
        controllerRef.current?.abort();
        controllerRef.current = null;
    }
    function startRequest(query) {
        cancelPending();
        const controller = new AbortController();
        controllerRef.current = controller;
        timerRef.current = setTimeout(() => {
            dispatch({ type: 'loading' });
            void loadRelationOptions(url, query, controller.signal).then((result) => {
                dispatch({ type: 'result', result });
            });
        }, query === '' ? 0 : debounceMs);
    }
    function showPreloaded() {
        cancelPending();
        const options = preloaded ?? [];
        dispatch({
            type: 'show-preloaded',
            options,
            capped: options.length >= RELATION_OPTIONS_CAP,
        });
    }
    function onOpenChange(open) {
        if (!open) {
            cancelPending();
            dispatch({ type: 'close' });
            return;
        }
        dispatch({ type: 'open' });
        if (!shouldFetchRelationOptions(hasPreloaded, ''))
            showPreloaded();
        else
            startRequest('');
    }
    function onQueryChange(query) {
        dispatch({ type: 'query', query });
        if (!shouldFetchRelationOptions(hasPreloaded, query)) {
            showPreloaded();
            return;
        }
        startRequest(query);
    }
    useEffect(() => {
        return () => {
            if (timerRef.current !== null)
                clearTimeout(timerRef.current);
            controllerRef.current?.abort();
        };
    }, []);
    return { ...state, onOpenChange, onQueryChange };
}
/**
 * Chip and dropdown label. A source with `optionLabels` fills `selectedLabels`.
 * Otherwise use the label from the option the user picked, then the raw id.
 */
export function relationChoiceLabel(value, selectedLabels, options, emptyLabel) {
    if (value === RELATION_EMPTY_TOKEN)
        return emptyLabel ?? 'None';
    if (Object.prototype.hasOwnProperty.call(selectedLabels, value))
        return selectedLabels[value];
    const picked = options?.find((option) => String(option.value) === value);
    return picked?.label ?? value;
}
