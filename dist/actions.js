import { normalizeValidator } from "./validator.js";
/**
 * `before` called `cancel()`. Not a failure: the handler turns it into
 * an error toast and leaves every other exception alone.
 */
class ActionCancelledError extends Error {
    constructor(message) {
        super(message && message.length > 0 ? message : 'Action cancelled');
        this.name = 'ActionCancelledError';
    }
}
export function isActionCancelled(error) {
    return error instanceof ActionCancelledError;
}
export function cancelAction(message) {
    throw new ActionCancelledError(message);
}
export class ActionDef {
    name;
    labelText;
    colorValue = 'default';
    abilityName;
    visibleFn;
    hiddenFn;
    isBulk = false;
    /** Header action: no row. `actions.attach()` sets this. */
    isHeader = false;
    /** Denied record actions render disabled, with the policy message as the tooltip. */
    tooltipOnDenial = false;
    /** Set by a prebuilt factory. `.run()` throws so the built-in handler stays. */
    handlerLocked = false;
    /**
     * From a record page, redirect to the resource index instead of back.
     * Set by `actions.delete()`. A custom action named `delete` does not
     * get this, and another action can opt in.
     */
    redirectsToIndexFromRecord = false;
    /** Merged over `defaultConfirm` when the action has one, otherwise the confirm itself. */
    confirmOverride;
    /** Copy that needs the resource labels. Resolved in `buildActionSpec`. */
    defaultConfirm;
    /** Toast copy. Resolved in `handleAction` when nothing else set a toast. */
    defaultSuccess;
    successText;
    beforeHook;
    afterHook;
    formDefs;
    fillFn;
    validatorRef;
    handler;
    constructor(name) {
        this.name = name;
    }
    label(label) {
        this.labelText = label;
        return this;
    }
    color(color) {
        this.colorValue = color;
        return this;
    }
    /** Ability checked for this action; defaults to the action name */
    ability(name) {
        this.abilityName = name;
        return this;
    }
    /**
     * Extra allow condition, checked with the ability on the index, the
     * form page, and again when the action runs. Both `.visible()` and
     * `.hidden()` must pass when both are set.
     */
    visible(fn) {
        this.visibleFn = fn;
        return this;
    }
    /** Inverse of `.visible()`. The action is allowed only when this returns false. */
    hidden(fn) {
        this.hiddenFn = fn;
        return this;
    }
    /** Operates on a selection: handler receives records (recordIds[] in the body) */
    bulk() {
        this.isBulk = true;
        return this;
    }
    /**
     * After a successful run from a record page, redirect to the resource
     * index. A table post still redirects back.
     */
    // fallow-ignore-next-line unused-class-member -- public fluent method; actions.delete() calls it
    redirectToIndexFromRecord() {
        this.redirectsToIndexFromRecord = true;
        return this;
    }
    /**
     * Show a denied record action as disabled, with the policy message as a
     * tooltip, instead of hiding it. A denial without a message still hides
     * the action. Header actions (no record) and bulk actions stay hidden.
     */
    authorizationTooltip() {
        this.tooltipOnDenial = true;
        return this;
    }
    /**
     * Confirm copy. Merges into a previous `.confirm()` and, for a prebuilt
     * action, into the label-aware defaults. A heading-only or body-only
     * call keeps the other lines.
     */
    confirm(spec) {
        this.confirmOverride = { ...this.confirmOverride, ...spec };
        return this;
    }
    /**
     * Replaces the prebuilt success toast. A string is used as-is. A function
     * receives the action context, including `skipped` and `resource.labels`.
     */
    // fallow-ignore-next-line unused-class-member -- public fluent method; resources call it
    successNotification(message) {
        this.successText = message;
        return this;
    }
    /** Runs once before the handler. For bulk delete, once around the whole set. */
    // fallow-ignore-next-line unused-class-member -- public fluent method; resources call it
    before(fn) {
        this.beforeHook = fn;
        return this;
    }
    /** Runs once after a successful handler. Skipped when `before` cancels or throws. */
    // fallow-ignore-next-line unused-class-member -- public fluent method; resources call it
    after(fn) {
        this.afterHook = fn;
        return this;
    }
    /** Modal form — reuses the same field schema system as resource forms */
    form(defs) {
        this.formDefs = defs;
        return this;
    }
    /** Initial modal-form values, computed from the record server-side */
    fill(fn) {
        this.fillFn = fn;
        return this;
    }
    /** Per-action VineJS validator — server stays the validation authority.
     *  Accepts a raw schema or a pre-compiled validator. */
    validate(validator) {
        this.validatorRef = normalizeValidator(validator);
        return this;
    }
    run(handler) {
        if (this.handlerLocked) {
            throw new Error(`Action "${this.name}" is prebuilt; use .before()/.after() instead of .run()`);
        }
        this.handler = handler;
        return this;
    }
}
export function action(name) {
    return new ActionDef(name);
}
