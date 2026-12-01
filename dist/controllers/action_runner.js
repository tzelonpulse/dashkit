import { cancelAction, isActionCancelled, } from "../actions.js";
import { flashError, flashSuccess } from "./handler_context.js";
/**
 * Vine, hooks, the handler, then a flash and a redirect. Authorization has
 * already run. A Vine failure is not caught: the session middleware flashes
 * the error bag and redirects back. `cancel()` flashes an error and
 * redirects back. Any other throw stays a 500.
 */
export async function runPreparedAction(ctx, definition, prepared, bindings) {
    const data = await validatedData(ctx, definition);
    const bucket = {};
    const actionContext = buildContext(ctx, prepared, bindings, data, notifier(bucket));
    const outcome = await invokeHandler(definition, actionContext);
    if (outcome.cancelled) {
        flashError(ctx, outcome.message);
        return ctx.response.redirect().back();
    }
    flashOutcome(ctx, outcome.result, bucket.toast, definition, actionContext);
    return redirectAfter(ctx, definition, bindings.indexUrl);
}
async function validatedData(ctx, definition) {
    if (!definition.validatorRef)
        return {};
    return (await ctx.request.validateUsing(definition.validatorRef));
}
function notifier(bucket) {
    return {
        success: (message) => {
            bucket.toast = { type: 'success', message };
        },
        info: (message) => {
            bucket.toast = { type: 'info', message };
        },
        error: (message) => {
            bucket.toast = { type: 'error', message };
        },
    };
}
function buildContext(ctx, prepared, bindings, data, notify) {
    return {
        record: prepared.record,
        records: prepared.records,
        data,
        source: bindings.source,
        notify,
        http: ctx,
        skipped: prepared.skipped,
        resource: bindings.resource,
        ...(bindings.owner !== undefined ? { owner: bindings.owner } : {}),
        ...(bindings.relation ? { relation: bindings.relation } : {}),
        cancel: cancelAction,
    };
}
async function invokeHandler(definition, actionContext) {
    try {
        return { cancelled: false, result: await runHandler(definition, actionContext) };
    }
    catch (error) {
        if (!isActionCancelled(error))
            throw error;
        return { cancelled: true, message: error.message };
    }
}
async function runHandler(definition, actionContext) {
    if (!definition.handler)
        return {};
    await runHook(definition.beforeHook, actionContext);
    const result = (await definition.handler(actionContext)) ?? {};
    await runHook(definition.afterHook, actionContext);
    return result;
}
async function runHook(hook, actionContext) {
    if (hook)
        await hook(actionContext);
}
function flashOutcome(ctx, result, collected, definition, actionContext) {
    writeToast(ctx, result.toast ?? collected ?? successToast(definition, actionContext));
}
function writeToast(ctx, toast) {
    if (!toast)
        return;
    if (toast.type === 'error')
        flashError(ctx, toast.message);
    else
        flashSuccess(ctx, toast.message);
}
function redirectAfter(ctx, definition, indexUrl) {
    if (leavesRecordPage(definition, ctx))
        return ctx.response.redirect().toPath(indexUrl);
    return ctx.response.redirect().back();
}
function leavesRecordPage(definition, ctx) {
    return definition.redirectsToIndexFromRecord && ctx.request.input('context') !== 'table';
}
function successToast(definition, ctx) {
    const message = successMessage(definition, ctx);
    if (message === undefined)
        return undefined;
    return { type: 'success', message };
}
function successMessage(definition, ctx) {
    const custom = customSuccess(definition, ctx);
    if (custom !== undefined)
        return custom;
    if (!definition.defaultSuccess)
        return undefined;
    return definition.defaultSuccess(ctx.resource.labels, {
        deleted: deletedCount(ctx),
        skipped: ctx.skipped,
    });
}
function customSuccess(definition, ctx) {
    if (definition.successText === undefined)
        return undefined;
    if (typeof definition.successText === 'function')
        return definition.successText(ctx);
    return definition.successText;
}
function deletedCount(ctx) {
    if (ctx.records)
        return ctx.records.length;
    if (ctx.record)
        return 1;
    return 0;
}
