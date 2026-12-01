import { type FormDef, type TabsDef } from '../fields.ts';
/** One counter for every keyless tabs() in a single build. Not written onto the def. */
export interface TabsKeyState {
    index: number;
    seen: Set<string>;
}
export declare function createTabsKeyState(): TabsKeyState;
/**
 * Keyless tabs take the next `tabs-<n>` from one form-wide counter, in
 * declared order. An explicit key is used as given. The def is not mutated.
 */
export declare function takeTabsKey(def: TabsDef, state: TabsKeyState): string;
/**
 * Assigns default grid keys, then rejects duplicate field keys
 * (repeater templates are their own scope) and duplicate layout keys
 * among siblings. Mutates grid defs that omitted a key. Tabs keys are
 * assigned later, during the build, and are not written back here.
 */
export declare function prepareFormDefs(defs: FormDef[]): void;
