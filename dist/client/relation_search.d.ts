export declare const RELATION_EMPTY_TOKEN = "_none";
export interface ListedOption {
    value: unknown;
    label: string;
}
export type RelationOptionsResult = {
    kind: 'ok';
    rows: ListedOption[];
} | {
    kind: 'aborted';
} | {
    kind: 'error';
};
export interface RelationOptionsState {
    open: boolean;
    query: string;
    status: 'idle' | 'loading' | 'loaded' | 'error';
    options: ListedOption[];
    capped: boolean;
}
type RelationOptionsAction = {
    type: 'open';
} | {
    type: 'close';
} | {
    type: 'query';
    query: string;
} | {
    type: 'loading';
} | {
    type: 'show-preloaded';
    options: ListedOption[];
    capped: boolean;
} | {
    type: 'result';
    result: RelationOptionsResult;
};
/**
 * One options request. Aborted searches return `{ kind: 'aborted' }` so a
 * late response cannot replace a newer list. Any other failure, including
 * a non-OK HTTP status, is `{ kind: 'error' }`.
 */
export declare function loadRelationOptions(optionsUrl: string, query: string, signal: AbortSignal, fetchImpl?: typeof fetch): Promise<RelationOptionsResult>;
export declare function relationOptionsReducer(state: RelationOptionsState, action: RelationOptionsAction): RelationOptionsState;
/**
 * Opening a preloaded list with an empty query must not hit the network.
 * Every other open or query does.
 */
export declare function shouldFetchRelationOptions(hasPreloaded: boolean, query: string): boolean;
export declare function initialRelationOptionsState(preloaded?: ListedOption[]): RelationOptionsState;
/**
 * Relation options for a filter or a form field. `onOpenChange` and
 * `onQueryChange` start the request. The effect only aborts that request
 * when the component unmounts.
 */
export declare function useRelationOptions(url: string, { debounceMs, preloaded }: {
    debounceMs: number;
    preloaded?: ListedOption[];
}): {
    onOpenChange: (open: boolean) => void;
    onQueryChange: (query: string) => void;
    open: boolean;
    query: string;
    status: "idle" | "loading" | "loaded" | "error";
    options: ListedOption[];
    capped: boolean;
};
/**
 * Chip and dropdown label. A source with `optionLabels` fills `selectedLabels`.
 * Otherwise use the label from the option the user picked, then the raw id.
 */
export declare function relationChoiceLabel(value: string, selectedLabels: Record<string, string>, options: Array<{
    value: unknown;
    label: string;
}> | undefined, emptyLabel?: string): string;
export {};
