import { type ActionDef } from './actions.ts';
/**
 * Prebuilt deletes are ordinary `ActionDef`s. The handler only deletes.
 * `handleAction` runs `.before()` and `.after()`. `.run()` throws.
 */
export declare const actions: {
    delete<T = any>(): ActionDef<T>;
    bulkDelete<T = any>(): ActionDef<T>;
    /**
     * Header modal: one unattached record (the select is single) plus pivot
     * fields. The body contract is `recordIds[]`; a single id is wrapped
     * before Vine runs. Already-attached ids are skipped. Unknown ids, and
     * ids outside `attachQuery`, are a 422.
     */
    attach<T = any>(): ActionDef<T>;
    detach<T = any>(): ActionDef<T>;
    bulkDetach<T = any>(): ActionDef<T>;
};
