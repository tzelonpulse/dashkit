import { errors } from '@vinejs/vine';
import { action } from "./actions.js";
/** First letter down so a capitalized singular reads inside a question. */
function lowerFirst(value) {
    return value.charAt(0).toLowerCase() + value.slice(1);
}
function idOf(record, idKey) {
    const id = record[idKey];
    if (typeof id === 'string' || typeof id === 'number')
        return id;
    throw new Error(`Record is missing "${idKey}"`);
}
/**
 * The client says where the button was. A table refresh keeps filters,
 * page, and an embedded owner page. Anything else, including a call that
 * omits context, redirects a record action. Bulk without context still
 * refreshes, which is what a selection bar does.
 */
function navigationFor(ctx, bulk) {
    const surface = ctx.http.request.input('context');
    const onTable = surface === 'table' || (surface !== 'record' && bulk);
    if (onTable)
        return { refresh: true };
    return { redirect: ctx.resource.indexUrl };
}
async function executeDelete(ctx, bulk) {
    const targets = bulk ? (ctx.records ?? []) : ctx.record ? [ctx.record] : [];
    for (const record of targets) {
        await ctx.source.delete(idOf(record, ctx.resource.idKey));
    }
    return navigationFor(ctx, bulk);
}
function requireRelation(ctx) {
    if (!ctx.relation)
        throw new Error('Attach and detach require a many-to-many relation');
    return ctx.relation;
}
function pivotAttributes(data, keys) {
    const pivot = {};
    for (const key of keys) {
        const value = data[key];
        if (value === undefined || value === null || value === '')
            continue;
        pivot[key] = value;
    }
    return pivot;
}
function attachMessage(labels, attached, skipped) {
    if (attached === 1 && skipped === 0)
        return `${labels.singular} attached`;
    const noun = attached === 1 ? lowerFirst(labels.singular) : labels.plural;
    const base = `${attached} ${noun} attached`;
    return skipped > 0 ? `${base}, ${skipped} skipped` : base;
}
async function executeAttach(ctx) {
    const relation = requireRelation(ctx);
    const ids = Array.isArray(ctx.data.recordIds) ? ctx.data.recordIds : [];
    const present = await relation.present(ids);
    const missing = ids.filter((id) => !present.has(id));
    if (missing.length > 0) {
        throw new errors.E_VALIDATION_ERROR({
            errors: [{ field: 'recordIds', message: 'Unknown or unavailable record', rule: 'exists' }],
        });
    }
    const already = await relation.attached(ids);
    const fresh = ids.filter((id) => !already.has(id));
    const pivot = pivotAttributes(ctx.data, relation.pivotKeys);
    await relation.attach(fresh.map((id) => ({ id, pivot })));
    ctx.notify.success(attachMessage(ctx.resource.labels, fresh.length, ids.length - fresh.length));
}
async function executeDetach(ctx, bulk) {
    const relation = requireRelation(ctx);
    const targets = bulk ? (ctx.records ?? []) : ctx.record ? [ctx.record] : [];
    const ids = targets.map((record) => String(idOf(record, ctx.resource.idKey)));
    await relation.detach(ids);
    return navigationFor(ctx, bulk);
}
function lock(def) {
    def.handlerLocked = true;
    return def;
}
/**
 * Prebuilt deletes are ordinary `ActionDef`s. The handler only deletes.
 * `handleAction` runs `.before()` and `.after()`. `.run()` throws.
 */
export const actions = {
    delete() {
        const def = action('delete')
            .color('danger')
            .ability('delete')
            .authorizationTooltip()
            .redirectToIndexFromRecord();
        def.defaultConfirm = (labels) => ({
            heading: `Delete ${lowerFirst(labels.singular)}?`,
            body: 'This cannot be undone.',
            submit: 'Delete',
        });
        def.defaultSuccess = (labels) => `${labels.singular} deleted`;
        def.handler = (ctx) => executeDelete(ctx, false);
        return lock(def);
    },
    bulkDelete() {
        const def = action('bulkDelete')
            .label('Delete selected')
            .color('danger')
            .ability('delete')
            .bulk()
            .authorizationTooltip();
        def.defaultConfirm = (labels) => ({
            heading: `Delete selected ${labels.plural}?`,
        });
        def.defaultSuccess = (labels, counts) => {
            const noun = counts.deleted === 1 ? lowerFirst(labels.singular) : labels.plural;
            const base = `${counts.deleted} ${noun} deleted`;
            return counts.skipped > 0 ? `${base}, ${counts.skipped} skipped` : base;
        };
        def.handler = (ctx) => executeDelete(ctx, true);
        return lock(def);
    },
    /**
     * Header modal: one unattached record (the select is single) plus pivot
     * fields. The body contract is `recordIds[]`; a single id is wrapped
     * before Vine runs. Already-attached ids are skipped. Unknown ids, and
     * ids outside `attachQuery`, are a 422.
     */
    attach() {
        const def = action('attach').label('Attach').ability('attach');
        def.isHeader = true;
        def.handler = (ctx) => executeAttach(ctx);
        return lock(def);
    },
    detach() {
        const def = action('detach').color('danger').ability('detach');
        def.defaultConfirm = (labels) => ({
            heading: `Detach ${lowerFirst(labels.singular)}?`,
            submit: 'Detach',
        });
        def.defaultSuccess = (labels, counts) => detachMessage(labels, counts);
        def.handler = (ctx) => executeDetach(ctx, false);
        return lock(def);
    },
    bulkDetach() {
        const def = action('bulkDetach').label('Detach selected').color('danger').ability('detach').bulk();
        def.defaultConfirm = (labels) => ({
            heading: `Detach selected ${labels.plural}?`,
        });
        def.defaultSuccess = (labels, counts) => detachMessage(labels, counts);
        def.handler = (ctx) => executeDetach(ctx, true);
        return lock(def);
    },
};
function detachMessage(labels, counts) {
    const noun = counts.deleted === 1 ? lowerFirst(labels.singular) : labels.plural;
    const base = `${counts.deleted} ${noun} detached`;
    return counts.skipped > 0 ? `${base}, ${counts.skipped} skipped` : base;
}
